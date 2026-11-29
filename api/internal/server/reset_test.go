package server

import (
	"context"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/rippinrobr/hue-value/api/internal/mail"
)

// fakeMailer keeps the emails it's given.
type fakeMailer struct {
	mu   sync.Mutex
	sent []mail.Message
}

func (f *fakeMailer) Send(ctx context.Context, m mail.Message) (string, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.sent = append(f.sent, m)
	return "fake-id", nil
}

func (f *fakeMailer) messages() []mail.Message {
	f.mu.Lock()
	defer f.mu.Unlock()
	return append([]mail.Message(nil), f.sent...)
}

// requestReset asks for a reset link, waits for the email and returns how many were sent.
func requestReset(t *testing.T, h http.Handler, acct *accounts, email string) int {
	t.Helper()
	rec := call(t, h, "/v1/auth/password-reset", `{"email":"`+email+`"}`, "", nil)
	if rec.Code != http.StatusAccepted {
		t.Fatalf("reset for %s: %d %s", email, rec.Code, rec.Body)
	}
	acct.sending.Wait()
	return len(acct.mailer.(*fakeMailer).messages())
}

// tokenFrom pulls the token out of the reset link in an email.
func tokenFrom(t *testing.T, m mail.Message) string {
	t.Helper()
	const prefix = "https://app.test/reset-password#token="
	i := strings.Index(m.Text, prefix)
	if i < 0 {
		t.Fatalf("no reset link in %q", m.Text)
	}
	raw := strings.Fields(m.Text[i+len(prefix):])[0]
	token, err := url.QueryUnescape(raw)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(m.HTML, prefix+raw) {
		t.Error("the HTML version has a different link")
	}
	return token
}

func TestPasswordReset(t *testing.T) {
	h, acct, logs := newTestServerWithAccounts(t)
	now := time.Date(2026, 11, 29, 12, 0, 0, 0, time.UTC)
	acct.now = func() time.Time { return now }
	old := signUp(t, h, "painter@example.com", "correct horse")

	if n := requestReset(t, h, acct, " Painter@Example.com "); n != 1 {
		t.Fatalf("%d emails sent", n)
	}
	m := acct.mailer.(*fakeMailer).messages()[0]
	if m.To != "painter@example.com" || !strings.Contains(m.Subject, "Reset") ||
		!strings.HasPrefix(m.IdempotencyKey, "password-reset/") || !strings.Contains(m.Text, "1 hour") {
		t.Errorf("email %+v", m)
	}
	token := tokenFrom(t, m)
	if strings.Contains(logs.String(), token) {
		t.Error("the reset token reached the logs")
	}

	var e errorBody
	if rec := call(t, h, "/v1/auth/password-reset/confirm", `{"token":"`+token+`","password":"short"}`, "", &e); rec.Code != http.StatusBadRequest || e.Code != "bad_request" {
		t.Errorf("short password: %d %+v", rec.Code, e)
	}
	if rec := call(t, h, "/v1/auth/password-reset/confirm", `{"token":"`+token+`","password":"a new horse"}`, "", nil); rec.Code != http.StatusNoContent {
		t.Fatalf("confirm: %d %s", rec.Code, rec.Body)
	}

	// The link works once, the new password works, the old one doesn't, and every device was
	// signed out.
	if rec := call(t, h, "/v1/auth/password-reset/confirm", `{"token":"`+token+`","password":"another horse"}`, "", &e); rec.Code != http.StatusBadRequest || e.Code != "invalid_reset_token" {
		t.Errorf("second use: %d %+v", rec.Code, e)
	}
	if rec := call(t, h, "/v1/auth/login", `{"email":"painter@example.com","password":"a new horse"}`, "", nil); rec.Code != http.StatusOK {
		t.Errorf("new password: %d", rec.Code)
	}
	if rec := call(t, h, "/v1/auth/login", `{"email":"painter@example.com","password":"correct horse"}`, "", nil); rec.Code != http.StatusUnauthorized {
		t.Errorf("old password: %d", rec.Code)
	}
	if rec := call(t, h, "/v1/auth/refresh", `{"refreshToken":"`+old.RefreshToken+`"}`, "", nil); rec.Code != http.StatusUnauthorized {
		t.Errorf("a session from before the reset still works: %d", rec.Code)
	}
}

func TestResetLinksExpireAndAreReplaced(t *testing.T) {
	h, acct, _ := newTestServerWithAccounts(t)
	now := time.Now()
	acct.now = func() time.Time { return now }
	signUp(t, h, "a@example.com", "correct horse")
	confirm := func(token string) int {
		return call(t, h, "/v1/auth/password-reset/confirm", `{"token":"`+token+`","password":"a new horse"}`, "", nil).Code
	}

	requestReset(t, h, acct, "a@example.com")
	requestReset(t, h, acct, "a@example.com")
	sent := acct.mailer.(*fakeMailer).messages()
	first, second := tokenFrom(t, sent[0]), tokenFrom(t, sent[1])
	if sent[0].IdempotencyKey == sent[1].IdempotencyKey {
		t.Error("two requests share an idempotency key, so the second email would be dropped")
	}
	if code := confirm(first); code != http.StatusBadRequest {
		t.Errorf("a replaced link still works: %d", code)
	}
	now = now.Add(resetTTL)
	if code := confirm(second); code != http.StatusBadRequest {
		t.Errorf("a link works after an hour: %d", code)
	}
	if code := confirm("made-up"); code != http.StatusBadRequest {
		t.Errorf("a made-up token: %d", code)
	}
}

func TestResetSaysNothingAboutWhichAddressesHaveAccounts(t *testing.T) {
	h, acct, _ := newTestServerWithAccounts(t)
	if n := requestReset(t, h, acct, "nobody@example.com"); n != 0 {
		t.Errorf("%d emails sent to an address with no account", n)
	}
	var e errorBody
	if rec := call(t, h, "/v1/auth/password-reset", `{"email":"not an email"}`, "", &e); rec.Code != http.StatusBadRequest {
		t.Errorf("bad address: %d", rec.Code)
	}
}

func TestResetEmailsAreLimitedPerAddress(t *testing.T) {
	h, acct, _ := newTestServerWithAccounts(t)
	signUp(t, h, "a@example.com", "correct horse")
	for i := 0; i < acct.resetEmail.Burst+2; i++ {
		requestReset(t, h, acct, "a@example.com") // still 202 past the limit
	}
	if n := len(acct.mailer.(*fakeMailer).messages()); n != acct.resetEmail.Burst {
		t.Errorf("%d emails sent, want %d", n, acct.resetEmail.Burst)
	}
}
