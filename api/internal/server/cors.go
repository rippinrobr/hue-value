package server

import (
	"net/http"
	"strings"
)

// corsMethods and corsHeaders are what the web app may send. Tokens travel in the
// Authorization header, never cookies, so credentials aren't allowed.
const (
	corsMethods = "GET, POST, PUT, PATCH, DELETE, OPTIONS"
	corsHeaders = "Authorization, Content-Type"
	corsMaxAge  = "86400"
)

// originMatcher holds the web origins allowed to call the API. A pattern may hold one "*",
// which matches part of a single host label, such as https://*-hue-value.rippinrobr.workers.dev
// for Cloudflare's per-branch preview addresses.
type originMatcher []string

func (m originMatcher) allows(origin string) bool {
	for _, p := range m {
		before, after, wild := strings.Cut(p, "*")
		if !wild {
			if origin == p {
				return true
			}
			continue
		}
		if len(origin) <= len(before)+len(after) || !strings.HasPrefix(origin, before) || !strings.HasSuffix(origin, after) {
			continue
		}
		if middle := origin[len(before) : len(origin)-len(after)]; !strings.ContainsAny(middle, "./:@") {
			return true
		}
	}
	return false
}

// cors lets the web app at an allowed origin call the API from the browser, and answers
// preflight requests itself so they never reach the router.
func cors(allowed originMatcher, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		w.Header().Add("Vary", "Origin")
		ok := origin != "" && allowed.allows(origin)
		if ok {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Access-Control-Expose-Headers", "Retry-After")
		}
		if r.Method == http.MethodOptions && r.Header.Get("Access-Control-Request-Method") != "" {
			if ok {
				w.Header().Set("Access-Control-Allow-Methods", corsMethods)
				w.Header().Set("Access-Control-Allow-Headers", corsHeaders)
				w.Header().Set("Access-Control-Max-Age", corsMaxAge)
			}
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}
