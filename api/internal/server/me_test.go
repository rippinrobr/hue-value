package server

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"time"
)

// send makes any request with an optional JSON body and bearer token, decoding the reply into out.
func send(t *testing.T, h http.Handler, method, path, body, token string, out any) int {
	t.Helper()
	req := httptest.NewRequest(method, path, strings.NewReader(body))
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
			t.Fatalf("%s %s: %v in %s", method, path, err, rec.Body)
		}
	}
	return rec.Code
}

type settingsBody struct {
	Line      string    `json:"line"`
	Medium    string    `json:"medium"`
	Remember  bool      `json:"remember"`
	Palette   string    `json:"palette"`
	Paint     string    `json:"paint"`
	UpdatedAt time.Time `json:"updatedAt"`
}

func TestMe(t *testing.T) {
	h, _, _ := newTestServerWithAccounts(t)
	s := signUp(t, h, "painter@example.com", "correct horse")

	var me struct {
		ID, Email, DisplayName string
	}
	if code := send(t, h, http.MethodGet, "/v1/me", "", s.AccessToken, &me); code != http.StatusOK || me.Email != "painter@example.com" || me.DisplayName != "Rob" || me.ID != s.User.ID {
		t.Fatalf("GET /v1/me: %d %+v", code, me)
	}
	if code := send(t, h, http.MethodPatch, "/v1/me", `{"displayName":"  Robert "}`, s.AccessToken, &me); code != http.StatusOK || me.DisplayName != "Robert" {
		t.Errorf("rename: %d %+v", code, me)
	}
	if code := send(t, h, http.MethodPatch, "/v1/me", `{}`, s.AccessToken, &me); code != http.StatusOK || me.DisplayName != "Robert" {
		t.Errorf("an empty change changed something: %d %+v", code, me)
	}
	if code := send(t, h, http.MethodPatch, "/v1/me", `{"displayName":"`+strings.Repeat("x", 61)+`"}`, s.AccessToken, nil); code != http.StatusBadRequest {
		t.Errorf("long name: %d", code)
	}
	if code := send(t, h, http.MethodGet, "/v1/me", "", s.AccessToken, &me); me.DisplayName != "Robert" {
		t.Errorf("the rename didn't stick: %d %+v", code, me)
	}
}

func TestMeNeedsAValidToken(t *testing.T) {
	h, acct, _ := newTestServerWithAccounts(t)
	now := time.Now()
	acct.now = func() time.Time { return now }
	s := signUp(t, h, "a@example.com", "correct horse")
	for _, c := range []struct{ method, path, body string }{
		{http.MethodGet, "/v1/me", ""},
		{http.MethodPatch, "/v1/me", `{"displayName":"x"}`},
		{http.MethodGet, "/v1/me/settings", ""},
		{http.MethodPatch, "/v1/me/settings", `{"remember":true}`},
	} {
		for _, token := range []string{"", "made-up"} {
			if code := send(t, h, c.method, c.path, c.body, token, nil); code != http.StatusUnauthorized {
				t.Errorf("%s %s with token %q: %d", c.method, c.path, token, code)
			}
		}
	}
	now = now.Add(accessTTL)
	if code := send(t, h, http.MethodGet, "/v1/me", "", s.AccessToken, nil); code != http.StatusUnauthorized {
		t.Errorf("an expired access token worked: %d", code)
	}
}

func TestSettings(t *testing.T) {
	h, acct, _ := newTestServerWithAccounts(t)
	now := time.Date(2026, 11, 29, 12, 0, 0, 0, time.UTC)
	acct.now = func() time.Time { return now }
	s := signUp(t, h, "a@example.com", "correct horse")
	tok := s.AccessToken

	var st settingsBody
	if code := send(t, h, http.MethodGet, "/v1/me/settings", "", tok, &st); code != http.StatusOK ||
		st != (settingsBody{Line: "artisan", Medium: "water-mixable-oil", Palette: "mono", UpdatedAt: now}) {
		t.Fatalf("defaults: %d %+v", code, st)
	}

	now = now.Add(time.Minute)
	if code := send(t, h, http.MethodPatch, "/v1/me/settings", `{"line":"cobra","medium":"acrylic","remember":true,"palette":"zorn"}`, tok, &st); code != http.StatusOK ||
		st != (settingsBody{Line: "cobra", Medium: "acrylic", Remember: true, Palette: "zorn", UpdatedAt: now}) {
		t.Fatalf("change: %d %+v", code, st)
	}
	// The first paint of each line, so the test doesn't depend on particular ids.
	cobra := testCatalog(t).LineItems("cobra")[0].ID
	artisan := testCatalog(t).LineItems("artisan")[0].ID
	if code := send(t, h, http.MethodPatch, "/v1/me/settings", `{"paint":"`+cobra+`"}`, tok, &st); code != http.StatusOK || st.Paint != cobra || st.Line != "cobra" || !st.Remember {
		t.Errorf("set paint: %d %+v", code, st)
	}
	var again settingsBody
	if send(t, h, http.MethodGet, "/v1/me/settings", "", tok, &again); again != st {
		t.Errorf("not saved: %+v vs %+v", again, st)
	}

	// Moving to a line without that paint clears it; naming a paint from the new line keeps it.
	if send(t, h, http.MethodPatch, "/v1/me/settings", `{"line":"artisan"}`, tok, &st); st.Paint != "" {
		t.Errorf("a Cobra paint stayed with the Artisan line: %+v", st)
	}
	if send(t, h, http.MethodPatch, "/v1/me/settings", `{"line":"artisan","paint":"`+artisan+`"}`, tok, &st); st.Paint != artisan {
		t.Errorf("paint with its line: %+v", st)
	}
	if send(t, h, http.MethodPatch, "/v1/me/settings", `{"paint":""}`, tok, &st); st.Paint != "" {
		t.Errorf("clearing the paint: %+v", st)
	}

	// Every medium is accepted.
	for _, medium := range []string{"oil", "gouache", "watercolor", "charcoal", "graphite", "water-mixable-oil"} {
		if code := send(t, h, http.MethodPatch, "/v1/me/settings", `{"medium":"`+medium+`"}`, tok, &st); code != http.StatusOK || st.Medium != medium {
			t.Errorf("medium %s: %d %+v", medium, code, st)
		}
	}

	for _, body := range []string{
		`{"line":"prismacolor"}`,
		`{"medium":"crayon"}`,
		`{"palette":"rainbow"}`,
		`{"paint":"no-such-paint"}`,
		`{"line":"artisan","paint":"` + cobra + `"}`,
		`{"remember":"yes"}`,
	} {
		var e errorBody
		if code := send(t, h, http.MethodPatch, "/v1/me/settings", body, tok, &e); code != http.StatusBadRequest || e.Message == "" {
			t.Errorf("%s: %d %+v", body, code, e)
		}
	}
	// A refused change leaves the settings as they were.
	if send(t, h, http.MethodGet, "/v1/me/settings", "", tok, &again); again.Line != "artisan" || again.Palette != "zorn" {
		t.Errorf("a refused change changed something: %+v", again)
	}
}

func TestSettingsAreSeparatePerAccount(t *testing.T) {
	h, _, _ := newTestServerWithAccounts(t)
	a := signUp(t, h, "a@example.com", "correct horse")
	b := signUp(t, h, "b@example.com", "correct horse")
	send(t, h, http.MethodPatch, "/v1/me/settings", `{"palette":"primary"}`, a.AccessToken, nil)
	var st settingsBody
	if send(t, h, http.MethodGet, "/v1/me/settings", "", b.AccessToken, &st); st.Palette != "mono" {
		t.Errorf("one account's settings reached another: %+v", st)
	}
}

func TestHiddenLines(t *testing.T) {
	h, _, _ := newTestServerWithAccounts(t)
	tok := signUp(t, h, "a@example.com", "correct horse").AccessToken
	type body struct {
		Line        string   `json:"line"`
		HiddenLines []string `json:"hiddenLines"`
	}
	var st body
	if send(t, h, http.MethodGet, "/v1/me/settings", "", tok, &st); st.HiddenLines == nil || len(st.HiddenLines) != 0 {
		t.Fatalf("a new account sees every line: %+v", st)
	}

	// The oil lines, in catalog order; all but the first can be hidden.
	var oil []string
	for _, l := range testCatalog(t).Lines {
		if l.Medium == "oil" {
			oil = append(oil, l.ID)
		}
	}
	if len(oil) < 3 {
		t.Fatalf("the test needs three oil lines: %v", oil)
	}
	// Sent out of order and twice, they come back once each, in catalog order.
	sent := fmt.Sprintf(`{"hiddenLines":[%q,%q,%q]}`, oil[2], oil[1], oil[2])
	if code := send(t, h, http.MethodPatch, "/v1/me/settings", sent, tok, &st); code != http.StatusOK ||
		!slices.Equal(st.HiddenLines, []string{oil[1], oil[2]}) {
		t.Errorf("hide two: %d %+v", code, st)
	}
	// Other changes leave them be.
	if send(t, h, http.MethodPatch, "/v1/me/settings", `{"palette":"zorn"}`, tok, &st); !slices.Equal(st.HiddenLines, []string{oil[1], oil[2]}) {
		t.Errorf("a palette change dropped the hidden lines: %+v", st)
	}
	if send(t, h, http.MethodGet, "/v1/me/settings", "", tok, &st); !slices.Equal(st.HiddenLines, []string{oil[1], oil[2]}) {
		t.Errorf("not saved: %+v", st)
	}

	var e errorBody
	all, _ := json.Marshal(map[string][]string{"hiddenLines": oil})
	if code := send(t, h, http.MethodPatch, "/v1/me/settings", string(all), tok, &e); code != http.StatusBadRequest ||
		!strings.Contains(e.Message, "at least one oil line") {
		t.Errorf("hiding every oil line: %d %+v", code, e)
	}
	if code := send(t, h, http.MethodPatch, "/v1/me/settings", `{"hiddenLines":["prismacolor"]}`, tok, &e); code != http.StatusBadRequest {
		t.Errorf("an unknown line: %d %+v", code, e)
	}
	if send(t, h, http.MethodPatch, "/v1/me/settings", `{"hiddenLines":[]}`, tok, &st); len(st.HiddenLines) != 0 {
		t.Errorf("showing them all again: %+v", st)
	}
}
