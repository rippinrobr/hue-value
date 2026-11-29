package mail

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"
)

// fakeResend answers each POST /emails with the next of replies, and records the requests.
type fakeResend struct {
	mu       sync.Mutex
	replies  []func(w http.ResponseWriter)
	requests []*http.Request
	bodies   []map[string]any
}

func (f *fakeResend) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	f.mu.Lock()
	defer f.mu.Unlock()
	var body map[string]any
	_ = json.NewDecoder(r.Body).Decode(&body)
	f.requests = append(f.requests, r)
	f.bodies = append(f.bodies, body)
	reply := f.replies[min(len(f.requests), len(f.replies))-1]
	reply(w)
}

func status(code int, body string, headers ...string) func(w http.ResponseWriter) {
	return func(w http.ResponseWriter) {
		for i := 0; i+1 < len(headers); i += 2 {
			w.Header().Set(headers[i], headers[i+1])
		}
		w.WriteHeader(code)
		w.Write([]byte(body))
	}
}

func newTestResend(t *testing.T, replies ...func(w http.ResponseWriter)) (*Resend, *fakeResend, *[]time.Duration) {
	t.Helper()
	f := &fakeResend{replies: replies}
	srv := httptest.NewServer(f)
	t.Cleanup(srv.Close)
	r := NewResend("re_test", "Hue & Value <hello@mail.huevalue.com>")
	r.BaseURL = srv.URL
	var waits []time.Duration
	r.sleep = func(ctx context.Context, d time.Duration) error { waits = append(waits, d); return ctx.Err() }
	return r, f, &waits
}

var msg = Message{To: "a@example.com", Subject: "Hi", Text: "text", HTML: "<p>html</p>", IdempotencyKey: "password-reset/r1"}

func TestSend(t *testing.T) {
	r, f, waits := newTestResend(t, status(200, `{"id":"email-1"}`))
	id, err := r.Send(context.Background(), msg)
	if err != nil || id != "email-1" {
		t.Fatalf("Send = %q, %v", id, err)
	}
	req, body := f.requests[0], f.bodies[0]
	if req.URL.Path != "/emails" || req.Header.Get("Authorization") != "Bearer re_test" ||
		req.Header.Get("Idempotency-Key") != "password-reset/r1" {
		t.Errorf("request %s %v", req.URL.Path, req.Header)
	}
	if body["from"] != "Hue & Value <hello@mail.huevalue.com>" || body["subject"] != "Hi" ||
		body["text"] != "text" || body["html"] != "<p>html</p>" {
		t.Errorf("body %v", body)
	}
	if to, _ := body["to"].([]any); len(to) != 1 || to[0] != "a@example.com" {
		t.Errorf("to %v", body["to"])
	}
	if len(*waits) != 0 {
		t.Errorf("waited %v", *waits)
	}
}

func TestSendRetries(t *testing.T) {
	r, f, waits := newTestResend(t,
		status(500, `{"name":"internal_server_error","message":"oops"}`),
		status(429, `{"name":"rate_limit_exceeded","message":"slow down"}`, "Retry-After", "5"),
		status(200, `{"id":"email-2"}`))
	id, err := r.Send(context.Background(), msg)
	if err != nil || id != "email-2" || len(f.requests) != 3 {
		t.Fatalf("Send = %q, %v after %d tries", id, err, len(f.requests))
	}
	// One second, then the five Retry-After asked for rather than two.
	if want := []time.Duration{time.Second, 5 * time.Second}; len(*waits) != 2 || (*waits)[0] != want[0] || (*waits)[1] != want[1] {
		t.Errorf("waits %v, want %v", *waits, want)
	}
	for _, req := range f.requests {
		if req.Header.Get("Idempotency-Key") != "password-reset/r1" {
			t.Error("a retry dropped the idempotency key")
		}
	}
}

func TestSendDoesNotRetryRefusals(t *testing.T) {
	r, f, _ := newTestResend(t, status(403, `{"name":"validation_error","message":"The mail.huevalue.com domain is not verified."}`))
	_, err := r.Send(context.Background(), msg)
	var api *APIError
	if !errors.As(err, &api) || api.Status != 403 || !strings.Contains(err.Error(), "not verified") {
		t.Fatalf("err %v", err)
	}
	if len(f.requests) != 1 {
		t.Errorf("%d tries for a 403", len(f.requests))
	}
}

func TestSendGivesUp(t *testing.T) {
	r, f, _ := newTestResend(t, status(503, `{}`))
	if _, err := r.Send(context.Background(), msg); err == nil || !strings.Contains(err.Error(), "gave up after 4 tries") {
		t.Fatalf("err %v", err)
	}
	if len(f.requests) != 4 {
		t.Errorf("%d tries", len(f.requests))
	}
}

func TestPasswordResetEmail(t *testing.T) {
	link := "https://huevalue.com/reset-password#token=ABC&x=<y>"
	m := PasswordReset("a@example.com", link, time.Hour, "password-reset/r1")
	if !strings.Contains(m.Text, link) || !strings.Contains(m.Text, "1 hour") {
		t.Errorf("text %q", m.Text)
	}
	if !strings.Contains(m.HTML, "token=ABC&amp;x=%3cy%3e") || strings.Contains(m.HTML, "<y>") {
		t.Errorf("the HTML doesn't escape the link: %q", m.HTML)
	}
	for d, want := range map[time.Duration]string{time.Hour: "1 hour", 2 * time.Hour: "2 hours", 30 * time.Minute: "30 minutes", time.Minute: "1 minute"} {
		if got := duration(d); got != want {
			t.Errorf("duration(%v) = %q", d, got)
		}
	}
}

func TestLogHidesBodiesOutsideLocal(t *testing.T) {
	var buf bytes.Buffer
	log := slog.New(slog.NewTextHandler(&buf, nil))
	Log{Log: log}.Send(context.Background(), Message{To: "a@example.com", Text: "secret link"})
	if strings.Contains(buf.String(), "secret link") {
		t.Error("the body was logged")
	}
	buf.Reset()
	Log{Log: log, ShowBody: true}.Send(context.Background(), Message{To: "a@example.com", Text: "secret link"})
	if !strings.Contains(buf.String(), "secret link") {
		t.Error("the body wasn't logged locally")
	}
}
