// Package mail sends the API's emails: through Resend in staging and production, or to the log
// when no Resend key is set.
package mail

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"strconv"
	"time"
)

// Message is one email.
type Message struct {
	To      string
	Subject string
	Text    string
	HTML    string
	// IdempotencyKey makes a retried send deliver once. Resend remembers it for 24 hours.
	IdempotencyKey string
}

// Sender delivers a Message and returns the provider's id for it.
type Sender interface {
	Send(ctx context.Context, m Message) (string, error)
}

// Resend sends through Resend's REST API (resend.com/docs/api-reference/emails/send-email).
type Resend struct {
	APIKey  string
	From    string
	BaseURL string // defaults to https://api.resend.com
	Client  *http.Client
	// Attempts is how many times a send is tried; network errors, 429 and 5xx are retried.
	Attempts int
	// Backoff is the wait before the first retry; it doubles after each.
	Backoff time.Duration
	sleep   func(context.Context, time.Duration) error
}

// NewResend returns a Resend sender with sensible retry settings.
func NewResend(apiKey, from string) *Resend {
	return &Resend{
		APIKey:   apiKey,
		From:     from,
		BaseURL:  "https://api.resend.com",
		Client:   &http.Client{Timeout: 15 * time.Second},
		Attempts: 4,
		Backoff:  time.Second,
		sleep:    sleepCtx,
	}
}

func sleepCtx(ctx context.Context, d time.Duration) error {
	t := time.NewTimer(d)
	defer t.Stop()
	select {
	case <-t.C:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}

// An APIError is Resend refusing a send in a way a retry won't fix, such as a bad key or an
// unverified sender domain.
type APIError struct {
	Status  int
	Name    string
	Message string
}

func (e *APIError) Error() string {
	return fmt.Sprintf("resend: %d %s: %s", e.Status, e.Name, e.Message)
}

// Send delivers m, retrying with backoff on network errors, 429 (honoring Retry-After) and 5xx.
func (r *Resend) Send(ctx context.Context, m Message) (string, error) {
	body, err := json.Marshal(map[string]any{
		"from":    r.From,
		"to":      []string{m.To},
		"subject": m.Subject,
		"text":    m.Text,
		"html":    m.HTML,
	})
	if err != nil {
		return "", err
	}
	wait := r.Backoff
	var last error
	for attempt := 1; attempt <= max(r.Attempts, 1); attempt++ {
		if attempt > 1 {
			if err := r.sleep(ctx, wait); err != nil {
				return "", err
			}
			wait *= 2
		}
		id, retryAfter, err := r.post(ctx, body, m.IdempotencyKey)
		if err == nil {
			return id, nil
		}
		var api *APIError
		if errors.As(err, &api) && api.Status != http.StatusTooManyRequests && api.Status < 500 {
			return "", err
		}
		if retryAfter > wait {
			wait = min(retryAfter, 60*time.Second)
		}
		last = err
	}
	return "", fmt.Errorf("gave up after %d tries: %w", r.Attempts, last)
}

func (r *Resend) post(ctx context.Context, body []byte, idempotencyKey string) (id string, retryAfter time.Duration, err error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, r.BaseURL+"/emails", bytes.NewReader(body))
	if err != nil {
		return "", 0, err
	}
	req.Header.Set("Authorization", "Bearer "+r.APIKey)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("User-Agent", "hue-value-api")
	if idempotencyKey != "" {
		req.Header.Set("Idempotency-Key", idempotencyKey)
	}
	res, err := r.Client.Do(req)
	if err != nil {
		return "", 0, err
	}
	defer res.Body.Close()
	raw, _ := io.ReadAll(io.LimitReader(res.Body, 64<<10))
	if res.StatusCode/100 == 2 {
		var ok struct {
			ID string `json:"id"`
		}
		if err := json.Unmarshal(raw, &ok); err != nil || ok.ID == "" {
			return "", 0, fmt.Errorf("resend: unexpected reply %q", raw)
		}
		return ok.ID, 0, nil
	}
	var e struct{ Name, Message string }
	_ = json.Unmarshal(raw, &e)
	if s, err := strconv.Atoi(res.Header.Get("Retry-After")); err == nil && s > 0 {
		retryAfter = time.Duration(s) * time.Second
	}
	return "", retryAfter, &APIError{Status: res.StatusCode, Name: e.Name, Message: e.Message}
}

// Log writes emails to the log instead of sending them, for running without a Resend key.
// Bodies, which hold reset links, are only logged when ShowBody is set (local development).
type Log struct {
	Log      *slog.Logger
	ShowBody bool
}

// Send logs m.
func (l Log) Send(ctx context.Context, m Message) (string, error) {
	attrs := []any{"to", m.To, "subject", m.Subject}
	if l.ShowBody {
		attrs = append(attrs, "text", m.Text)
	}
	l.Log.Info("email not sent: no RESEND_API_KEY", attrs...)
	return "logged", nil
}
