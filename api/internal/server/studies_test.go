package server

import (
	"fmt"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/rippinrobr/hue-value/api/internal/store"
)

type studyBody struct {
	ID        string           `json:"id"`
	Name      string           `json:"name"`
	Title     string           `json:"title"`
	Medium    string           `json:"medium"`
	Line      string           `json:"line"`
	Settings  map[string]any   `json:"settings"`
	Mixes     []map[string]any `json:"mixes"`
	SavedAt   time.Time        `json:"savedAt"`
	CreatedAt time.Time        `json:"createdAt"`
	UpdatedAt time.Time        `json:"updatedAt"`
}

const studyA = "3f0c9a1e-7b2d-4c55-9e10-aa21b7c4d001"

func studyJSON(name string, saved time.Time, mix string) string {
	return fmt.Sprintf(`{"name":%q,"title":"Zorn palette study","medium":"oil","line":"gamblin",
		"settings":{"palette":"zorn","values":5,"saved":{"name":"Earthy"}},
		"mixes":[{"tone":1,"recipe":%q,"share":0.25}],"savedAt":%q}`, name, mix, saved.Format(time.RFC3339Nano))
}

func TestStudies(t *testing.T) {
	h, acct, _ := newTestServerWithAccounts(t)
	now := time.Date(2026, 12, 14, 12, 0, 0, 0, time.UTC)
	acct.now = func() time.Time { return now }
	tok := signUp(t, h, "a@example.com", "correct horse").AccessToken

	var list struct{ Studies []studyBody }
	if code := send(t, h, http.MethodGet, "/v1/studies", "", tok, &list); code != http.StatusOK || len(list.Studies) != 0 {
		t.Fatalf("empty list: %d %+v", code, list)
	}

	saved := now.Add(-time.Minute)
	var st studyBody
	if code := send(t, h, http.MethodPut, "/v1/studies/"+studyA, studyJSON(" still-life.jpg ", saved, "1 part Ivory Black"), tok, &st); code != http.StatusOK {
		t.Fatalf("save: %d %+v", code, st)
	}
	if st.ID != studyA || st.Name != "still-life.jpg" || st.Title != "Zorn palette study" || st.Medium != "oil" ||
		st.Line != "gamblin" || !st.SavedAt.Equal(saved) || !st.CreatedAt.Equal(now) {
		t.Errorf("saved %+v", st)
	}
	if st.Settings["palette"] != "zorn" || st.Settings["values"] != 5.0 ||
		st.Settings["saved"].(map[string]any)["name"] != "Earthy" ||
		len(st.Mixes) != 1 || st.Mixes[0]["recipe"] != "1 part Ivory Black" {
		t.Errorf("settings and mixes come back as sent: %+v %+v", st.Settings, st.Mixes)
	}

	// A later save replaces it; the time it was first saved stays.
	now = now.Add(time.Minute)
	if send(t, h, http.MethodPut, "/v1/studies/"+studyA, studyJSON("still-life.jpg", now, "2 parts Ivory Black"), tok, &st); st.Mixes[0]["recipe"] != "2 parts Ivory Black" ||
		!st.CreatedAt.Equal(now.Add(-time.Minute)) || !st.UpdatedAt.Equal(now) {
		t.Errorf("saved over: %+v", st)
	}
	// An older save, say from a device that was offline, doesn't win: the newer one comes back.
	if code := send(t, h, http.MethodPut, "/v1/studies/"+studyA, studyJSON("still-life.jpg", saved, "stale"), tok, &st); code != http.StatusOK ||
		st.Mixes[0]["recipe"] != "2 parts Ivory Black" || !st.SavedAt.Equal(now) {
		t.Errorf("an older save: %d %+v", code, st)
	}
	if send(t, h, http.MethodGet, "/v1/studies/"+studyA, "", tok, &st); st.Mixes[0]["recipe"] != "2 parts Ivory Black" {
		t.Errorf("get: %+v", st)
	}

	// The list is newest save first.
	other := "5b7e2c40-0000-4000-8000-000000000002"
	send(t, h, http.MethodPut, "/v1/studies/"+other, studyJSON("barn.png", now.Add(time.Minute), "x"), tok, nil)
	if send(t, h, http.MethodGet, "/v1/studies", "", tok, &list); len(list.Studies) != 2 || list.Studies[0].ID != other {
		t.Errorf("list: %+v", list)
	}

	if code := send(t, h, http.MethodDelete, "/v1/studies/"+studyA, "", tok, nil); code != http.StatusNoContent {
		t.Errorf("delete: %d", code)
	}
	if code := send(t, h, http.MethodGet, "/v1/studies/"+studyA, "", tok, nil); code != http.StatusNotFound {
		t.Errorf("deleted study: %d", code)
	}
	if code := send(t, h, http.MethodDelete, "/v1/studies/"+studyA, "", tok, nil); code != http.StatusNotFound {
		t.Errorf("deleting it again: %d", code)
	}
}

func TestStudyRules(t *testing.T) {
	h, acct, _ := newTestServerWithAccounts(t)
	now := time.Date(2026, 12, 14, 12, 0, 0, 0, time.UTC)
	acct.now = func() time.Time { return now }
	tok := signUp(t, h, "a@example.com", "correct horse").AccessToken
	ok := studyJSON("a.jpg", now, "x")
	big := strings.Repeat("x", 70<<10)
	for _, c := range []struct{ name, id, body, want string }{
		{"short id", "abc", ok, "8 to 64"},
		{"id with a slash-like char", "abcdefgh.ijk", ok, "8 to 64"},
		{"no name", studyA, studyJSON("  ", now, "x"), "Give the study a name"},
		{"long name", studyA, studyJSON(strings.Repeat("n", 201), now, "x"), "at most 200"},
		{"control character", studyA, strings.Replace(ok, `"a.jpg"`, `"a\u0007.jpg"`, 1), "aren't allowed"},
		{"unknown medium", studyA, strings.Replace(ok, `"oil"`, `"tempera"`, 1), "medium"},
		{"unknown line", studyA, strings.Replace(ok, `"gamblin"`, `"nope"`, 1), "no product line"},
		{"future save", studyA, studyJSON("a.jpg", now.Add(48*time.Hour), "x"), "future"},
		{"no settings", studyA, strings.Replace(ok, `"settings":{"palette":"zorn","values":5,"saved":{"name":"Earthy"}},`, "", 1), "settings"},
		{"too big", studyA, studyJSON("a.jpg", now, big), "64 KB"},
	} {
		var e errorBody
		if code := send(t, h, http.MethodPut, "/v1/studies/"+c.id, c.body, tok, &e); code != http.StatusBadRequest ||
			!strings.Contains(strings.ToLower(e.Message), strings.ToLower(c.want)) {
			t.Errorf("%s: %d %q", c.name, code, e.Message)
		}
	}
}

func TestStudiesBelongToTheirOwner(t *testing.T) {
	h, _, _ := newTestServerWithAccounts(t)
	a := signUp(t, h, "a@example.com", "correct horse").AccessToken
	b := signUp(t, h, "b@example.com", "correct horse").AccessToken
	now := time.Now().UTC()
	send(t, h, http.MethodPut, "/v1/studies/"+studyA, studyJSON("mine.jpg", now, "mine"), a, nil)

	var list struct{ Studies []studyBody }
	if send(t, h, http.MethodGet, "/v1/studies", "", b, &list); len(list.Studies) != 0 {
		t.Errorf("another account's studies are listed: %+v", list)
	}
	for _, method := range []string{http.MethodGet, http.MethodDelete} {
		if code := send(t, h, method, "/v1/studies/"+studyA, "", b, nil); code != http.StatusNotFound {
			t.Errorf("%s another account's study: %d", method, code)
		}
	}
	// The same id from another account is that account's own study, and leaves the first alone.
	send(t, h, http.MethodPut, "/v1/studies/"+studyA, studyJSON("theirs.jpg", now.Add(time.Second), "theirs"), b, nil)
	var st studyBody
	if send(t, h, http.MethodGet, "/v1/studies/"+studyA, "", a, &st); st.Name != "mine.jpg" {
		t.Errorf("the first account's study changed: %+v", st)
	}
	for _, c := range []struct{ method, path, body string }{
		{http.MethodGet, "/v1/studies", ""},
		{http.MethodPut, "/v1/studies/" + studyA, studyJSON("x.jpg", now, "x")},
		{http.MethodGet, "/v1/studies/" + studyA, ""},
		{http.MethodDelete, "/v1/studies/" + studyA, ""},
	} {
		if code := send(t, h, c.method, c.path, c.body, "", nil); code != http.StatusUnauthorized {
			t.Errorf("%s %s signed out: %d", c.method, c.path, code)
		}
	}
}

func TestStudyLimit(t *testing.T) {
	h, _, _ := newTestServerWithAccounts(t)
	tok := signUp(t, h, "a@example.com", "correct horse").AccessToken
	now := time.Now().UTC()
	for i := 0; i < store.MaxStudies; i++ {
		if code := send(t, h, http.MethodPut, fmt.Sprintf("/v1/studies/study-%04d", i), studyJSON("a.jpg", now, "x"), tok, nil); code != http.StatusOK {
			t.Fatalf("study %d: %d", i+1, code)
		}
	}
	// Saving over one at the limit is fine; a new one isn't.
	if code := send(t, h, http.MethodPut, "/v1/studies/study-0000", studyJSON("b.jpg", now.Add(time.Second), "x"), tok, nil); code != http.StatusOK {
		t.Errorf("saving over at the limit: %d", code)
	}
	var e errorBody
	if code := send(t, h, http.MethodPut, "/v1/studies/one-more-1", studyJSON("a.jpg", now, "x"), tok, &e); code != http.StatusBadRequest ||
		!strings.Contains(e.Message, "up to 500") {
		t.Errorf("past the limit: %d %+v", code, e)
	}
}
