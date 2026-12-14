package server

import (
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"

	"github.com/rippinrobr/hue-value/api/internal/apigen"
)

func TestOriginMatcher(t *testing.T) {
	m := originMatcher{"https://huevalue.com", "https://*-hue-value.rippinrobr.workers.dev", "http://localhost:5173"}
	for origin, want := range map[string]bool{
		"https://huevalue.com":                                true,
		"http://localhost:5173":                               true,
		"https://api-me-hue-value.rippinrobr.workers.dev":     true,
		"https://3f9a1c2b-hue-value.rippinrobr.workers.dev":   true,
		"https://www.huevalue.com":                            false,
		"http://huevalue.com":                                 false,
		"https://huevalue.com.evil.com":                       false,
		"https://evil.com/-hue-value.rippinrobr.workers.dev":  false,
		"https://a.b-hue-value.rippinrobr.workers.dev":        false,
		"https://-hue-value.rippinrobr.workers.dev":           false,
		"https://x-hue-value.rippinrobr.workers.dev.evil.com": false,
		"https://user@x-hue-value.rippinrobr.workers.dev":     false,
		"https://evil-hue-value.rippinrobr.workers.dev:8443":  false,
		"": false,
	} {
		if got := m.allows(origin); got != want {
			t.Errorf("allows(%q) = %v", origin, got)
		}
	}
}

func TestCORS(t *testing.T) {
	h, _ := newTestServer(t)

	preflight := httptest.NewRequest(http.MethodOptions, "/v1/me/settings", nil)
	preflight.Header.Set("Origin", "https://app.test")
	preflight.Header.Set("Access-Control-Request-Method", "PATCH")
	preflight.Header.Set("Access-Control-Request-Headers", "authorization, content-type")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, preflight)
	if rec.Code != http.StatusNoContent || rec.Header().Get("Access-Control-Allow-Origin") != "https://app.test" ||
		rec.Header().Get("Access-Control-Allow-Methods") != corsMethods || rec.Header().Get("Access-Control-Allow-Headers") != corsHeaders {
		t.Errorf("preflight: %d %v", rec.Code, rec.Header())
	}

	get := httptest.NewRequest(http.MethodGet, "/v1/health", nil)
	get.Header.Set("Origin", "https://app.test")
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, get)
	if rec.Code != http.StatusOK || rec.Header().Get("Access-Control-Allow-Origin") != "https://app.test" || rec.Header().Get("Vary") != "Origin" {
		t.Errorf("GET from the app: %d %v", rec.Code, rec.Header())
	}

	for _, r := range []*http.Request{preflight, get} {
		r.Header.Set("Origin", "https://evil.example")
		rec = httptest.NewRecorder()
		h.ServeHTTP(rec, r)
		if rec.Header().Get("Access-Control-Allow-Origin") != "" || rec.Header().Get("Access-Control-Allow-Methods") != "" {
			t.Errorf("%s from another site was allowed: %v", r.Method, rec.Header())
		}
	}
	if rec.Header().Get("Access-Control-Allow-Credentials") != "" {
		t.Error("credentials allowed")
	}
}

// Every method the API answers is one the web app may send.
func TestCORSAllowsEveryMethodInTheSpec(t *testing.T) {
	spec, err := apigen.GetSwagger()
	if err != nil {
		t.Fatal(err)
	}
	allowed := strings.Split(corsMethods, ", ")
	for path, item := range spec.Paths.Map() {
		for method := range item.Operations() {
			if !slices.Contains(allowed, method) {
				t.Errorf("%s %s isn't in the CORS methods %q", method, path, corsMethods)
			}
		}
	}
}
