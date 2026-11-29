package server

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/rippinrobr/hue-value/api/internal/auth"
)

type sessionBody struct {
	TokenType        string    `json:"tokenType"`
	AccessToken      string    `json:"accessToken"`
	AccessExpiresAt  time.Time `json:"accessExpiresAt"`
	RefreshToken     string    `json:"refreshToken"`
	RefreshExpiresAt time.Time `json:"refreshExpiresAt"`
	User             struct {
		ID          string `json:"id"`
		Email       string `json:"email"`
		DisplayName string `json:"displayName"`
	} `json:"user"`
}

// call sends a request with an optional JSON body and bearer token, and decodes a JSON reply into out.
func call(t *testing.T, h http.Handler, path, body, token string, out any) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest(http.MethodPost, path, strings.NewReader(body))
	if body != "" {
		req.Header.Set("Content-Type", "application/json")
	}
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if out != nil && rec.Body.Len() > 0 {
		if err := json.Unmarshal(rec.Body.Bytes(), out); err != nil {
			t.Fatalf("POST %s: %v in %s", path, err, rec.Body)
		}
	}
	return rec
}

func signUp(t *testing.T, h http.Handler, email, password string) sessionBody {
	t.Helper()
	var s sessionBody
	rec := call(t, h, "/v1/auth/signup", `{"email":"`+email+`","password":"`+password+`","displayName":" Rob "}`, "", &s)
	if rec.Code != http.StatusCreated {
		t.Fatalf("sign up: %d %s", rec.Code, rec.Body)
	}
	return s
}

func TestSignUpSignInRefreshSignOut(t *testing.T) {
	h, acct, logs := newTestServerWithAccounts(t)
	now := time.Date(2026, 11, 29, 12, 0, 0, 0, time.UTC)
	acct.now = func() time.Time { return now }

	s := signUp(t, h, "Painter@Example.com", "correct horse")
	if s.TokenType != "Bearer" || s.AccessToken == "" || s.RefreshToken == "" || s.AccessToken == s.RefreshToken {
		t.Errorf("tokens %+v", s)
	}
	if s.User.Email != "painter@example.com" || s.User.DisplayName != "Rob" || s.User.ID == "" {
		t.Errorf("user %+v", s.User)
	}
	if !s.AccessExpiresAt.Equal(now.Add(accessTTL)) || !s.RefreshExpiresAt.Equal(now.Add(refreshTTL)) {
		t.Errorf("expiry %v, %v", s.AccessExpiresAt, s.RefreshExpiresAt)
	}
	if strings.Contains(logs.String(), s.AccessToken) || strings.Contains(logs.String(), "correct horse") {
		t.Error("a token or password reached the logs")
	}

	var e errorBody
	if rec := call(t, h, "/v1/auth/signup", `{"email":"painter@example.com","password":"another one"}`, "", &e); rec.Code != http.StatusConflict || e.Code != "email_taken" {
		t.Errorf("second sign-up: %d %+v", rec.Code, e)
	}

	var in sessionBody
	rec := call(t, h, "/v1/auth/login", `{"email":" PAINTER@example.com","password":"correct horse"}`, "", &in)
	if rec.Code != http.StatusOK || in.User.ID != s.User.ID || in.AccessToken == s.AccessToken {
		t.Fatalf("sign in: %d %s", rec.Code, rec.Body)
	}
	if rec.Header().Get("Cache-Control") != "no-store" {
		t.Error("tokens may be cached")
	}

	// Refreshing swaps both tokens; the old refresh token is used up.
	now = now.Add(20 * time.Minute)
	var next sessionBody
	if rec := call(t, h, "/v1/auth/refresh", `{"refreshToken":"`+in.RefreshToken+`"}`, "", &next); rec.Code != http.StatusOK {
		t.Fatalf("refresh: %d %s", rec.Code, rec.Body)
	}
	if next.RefreshToken == in.RefreshToken || next.AccessToken == in.AccessToken || next.User.ID != s.User.ID {
		t.Errorf("refresh gave %+v", next)
	}
	if rec := call(t, h, "/v1/auth/refresh", `{"refreshToken":"`+in.RefreshToken+`"}`, "", &e); rec.Code != http.StatusUnauthorized || e.Code != "session_ended" {
		t.Errorf("reused refresh token: %d %+v", rec.Code, e)
	}

	// The first access token has expired; the new one signs out.
	if rec := call(t, h, "/v1/auth/logout", "", in.AccessToken, &e); rec.Code != http.StatusUnauthorized {
		t.Errorf("sign out with an expired token: %d", rec.Code)
	}
	if rec := call(t, h, "/v1/auth/logout", "", next.AccessToken, nil); rec.Code != http.StatusNoContent {
		t.Fatalf("sign out: %d %s", rec.Code, rec.Body)
	}
	if rec := call(t, h, "/v1/auth/refresh", `{"refreshToken":"`+next.RefreshToken+`"}`, "", &e); rec.Code != http.StatusUnauthorized {
		t.Errorf("refresh after sign-out: %d", rec.Code)
	}
	// The sign-up's own session is separate and still works.
	if rec := call(t, h, "/v1/auth/logout", "", s.AccessToken, nil); rec.Code != http.StatusUnauthorized {
		t.Errorf("sign-up's access token outlived its 15 minutes: %d", rec.Code)
	}
	if rec := call(t, h, "/v1/auth/refresh", `{"refreshToken":"`+s.RefreshToken+`"}`, "", nil); rec.Code != http.StatusOK {
		t.Errorf("sign-up's session ended with another device's: %d", rec.Code)
	}
}

func TestRefreshTokenExpires(t *testing.T) {
	h, acct, _ := newTestServerWithAccounts(t)
	now := time.Now()
	acct.now = func() time.Time { return now }
	s := signUp(t, h, "a@example.com", "correct horse")
	now = now.Add(refreshTTL)
	if rec := call(t, h, "/v1/auth/refresh", `{"refreshToken":"`+s.RefreshToken+`"}`, "", nil); rec.Code != http.StatusUnauthorized {
		t.Errorf("refresh after 30 days: %d", rec.Code)
	}
}

func TestSignInFailures(t *testing.T) {
	h, _, _ := newTestServerWithAccounts(t)
	signUp(t, h, "a@example.com", "correct horse")
	var wrongPassword, noAccount errorBody
	r1 := call(t, h, "/v1/auth/login", `{"email":"a@example.com","password":"wrong horse"}`, "", &wrongPassword)
	r2 := call(t, h, "/v1/auth/login", `{"email":"b@example.com","password":"correct horse"}`, "", &noAccount)
	if r1.Code != http.StatusUnauthorized || r2.Code != http.StatusUnauthorized {
		t.Fatalf("codes %d, %d", r1.Code, r2.Code)
	}
	if wrongPassword != noAccount {
		t.Errorf("the answers say which accounts exist: %+v vs %+v", wrongPassword, noAccount)
	}
}

func TestAuthInputRules(t *testing.T) {
	h, _, _ := newTestServerWithAccounts(t)
	for _, c := range []struct{ path, body string }{
		{"/v1/auth/signup", `{"email":"not an email","password":"correct horse"}`},
		{"/v1/auth/signup", `{"email":"a@example.com","password":"short"}`},
		{"/v1/auth/signup", `{"email":"a@example.com","password":"correct horse","displayName":"` + strings.Repeat("x", 61) + `"}`},
		{"/v1/auth/signup", `{"email":"a@example.com"}`},
		{"/v1/auth/signup", `not json`},
		{"/v1/auth/login", `{"email":"a@example.com","password":""}`},
		{"/v1/auth/refresh", `{"refreshToken":" "}`},
	} {
		var e errorBody
		if rec := call(t, h, c.path, c.body, "", &e); rec.Code != http.StatusBadRequest || e.Message == "" {
			t.Errorf("%s %s: %d %+v", c.path, c.body, rec.Code, e)
		}
	}
	if rec := call(t, h, "/v1/auth/logout", "", "", nil); rec.Code != http.StatusUnauthorized {
		t.Errorf("sign out with no token: %d", rec.Code)
	}
}

func TestWrongPasswordsAreLimitedPerAccount(t *testing.T) {
	h, acct, _ := newTestServerWithAccounts(t)
	signUp(t, h, "a@example.com", "correct horse")
	for i := 0; i < acct.perEmail.Burst; i++ {
		if rec := call(t, h, "/v1/auth/login", `{"email":"a@example.com","password":"wrong horse"}`, "", nil); rec.Code != http.StatusUnauthorized {
			t.Fatalf("try %d: %d", i+1, rec.Code)
		}
	}
	rec := call(t, h, "/v1/auth/login", `{"email":"A@example.com","password":"correct horse"}`, "", nil)
	if rec.Code != http.StatusTooManyRequests || rec.Header().Get("Retry-After") == "" {
		t.Fatalf("after %d wrong passwords: %d, Retry-After %q", acct.perEmail.Burst, rec.Code, rec.Header().Get("Retry-After"))
	}
	if rec := call(t, h, "/v1/auth/login", `{"email":"b@example.com","password":"correct horse"}`, "", nil); rec.Code != http.StatusUnauthorized {
		t.Errorf("another account was limited too: %d", rec.Code)
	}
}

func TestCallsAreLimitedPerAddress(t *testing.T) {
	h, acct, _ := newTestServerWithAccounts(t)
	acct.perIP = auth.NewLimiter(2, time.Hour)
	for i := 0; i < 2; i++ {
		call(t, h, "/v1/auth/refresh", `{"refreshToken":"nope"}`, "", nil)
	}
	if rec := call(t, h, "/v1/auth/login", `{"email":"a@example.com","password":"x"}`, "", nil); rec.Code != http.StatusTooManyRequests {
		t.Errorf("third call from one address: %d", rec.Code)
	}
}

func TestSignUpsAreLimitedPerAddress(t *testing.T) {
	h, acct, _ := newTestServerWithAccounts(t)
	for i := 0; i < acct.signupIP.Burst; i++ {
		signUp(t, h, "user"+string(rune('a'+i))+"@example.com", "correct horse")
	}
	if rec := call(t, h, "/v1/auth/signup", `{"email":"more@example.com","password":"correct horse"}`, "", nil); rec.Code != http.StatusTooManyRequests {
		t.Errorf("sign-up past the limit: %d", rec.Code)
	}
}

func TestClientAddress(t *testing.T) {
	var got string
	probe := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { got = clientIP(r.Context()) })
	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.RemoteAddr = "10.0.0.1:5555"
	req.Header.Set("Fly-Client-IP", "203.0.113.9")

	requestInfo(false, probe).ServeHTTP(httptest.NewRecorder(), req)
	if got != "10.0.0.1" {
		t.Errorf("off Fly.io, the header was trusted: %q", got)
	}
	requestInfo(true, probe).ServeHTTP(httptest.NewRecorder(), req)
	if got != "203.0.113.9" {
		t.Errorf("on Fly.io: %q", got)
	}
}
