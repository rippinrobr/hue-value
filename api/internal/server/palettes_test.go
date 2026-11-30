package server

import (
	"fmt"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/rippinrobr/hue-value/api/internal/store"
)

type paletteBody struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Line     string `json:"line"`
	Kind     string `json:"kind"`
	IsPublic bool   `json:"isPublic"`
	Tubes    []struct {
		Item, Role, Name, Code string
	} `json:"tubes"`
	UpdatedAt time.Time `json:"updatedAt"`
}

// ids of real Artisan paints, so the tests follow the catalog.
func artisan(t *testing.T, n int) []string {
	t.Helper()
	items := testCatalog(t).LineItems("artisan")
	ids := make([]string, n)
	for i := range ids {
		ids[i] = items[i].ID
	}
	return ids
}

func mono(name, main, darkener string) string {
	tubes := fmt.Sprintf(`{"item":%q,"role":"main"}`, main)
	if darkener != "" {
		tubes += fmt.Sprintf(`,{"item":%q,"role":"darkener"}`, darkener)
	}
	return fmt.Sprintf(`{"name":%q,"line":"artisan","kind":"monochrome","tubes":[%s]}`, name, tubes)
}

func TestPalettes(t *testing.T) {
	h, acct, _ := newTestServerWithAccounts(t)
	now := time.Date(2026, 11, 30, 12, 0, 0, 0, time.UTC)
	acct.now = func() time.Time { return now }
	tok := signUp(t, h, "a@example.com", "correct horse").AccessToken
	ids := artisan(t, 6)

	var list struct{ Palettes []paletteBody }
	if code := send(t, h, http.MethodGet, "/v1/palettes", "", tok, &list); code != http.StatusOK || len(list.Palettes) != 0 {
		t.Fatalf("empty list: %d %+v", code, list)
	}

	var p paletteBody
	if code := send(t, h, http.MethodPost, "/v1/palettes", mono("  Ultramarine study ", ids[0], ids[1]), tok, &p); code != http.StatusCreated {
		t.Fatalf("create: %d %+v", code, p)
	}
	if p.ID == "" || p.Name != "Ultramarine study" || p.Kind != "monochrome" || p.IsPublic || len(p.Tubes) != 2 ||
		p.Tubes[0].Item != ids[0] || p.Tubes[0].Role != "main" || p.Tubes[1].Role != "darkener" {
		t.Errorf("created %+v", p)
	}
	item := testCatalog(t).LineItems("artisan")[0]
	if p.Tubes[0].Name != item.Name || p.Tubes[0].Code != item.Code {
		t.Errorf("tube names and pigment codes come from the catalog: %+v", p.Tubes[0])
	}

	now = now.Add(time.Minute)
	limited := fmt.Sprintf(`{"name":"Earthy","line":"artisan","kind":"limited","tubes":[{"item":%q,"role":"main"},{"item":%q,"role":"main"},{"item":%q,"role":"main"}]}`, ids[2], ids[3], ids[4])
	var second paletteBody
	if code := send(t, h, http.MethodPost, "/v1/palettes", limited, tok, &second); code != http.StatusCreated {
		t.Fatalf("create limited: %d", code)
	}
	if send(t, h, http.MethodGet, "/v1/palettes", "", tok, &list); len(list.Palettes) != 2 || list.Palettes[0].ID != second.ID {
		t.Errorf("list, newest change first: %+v", list)
	}

	// Change some fields; the rest stay.
	now = now.Add(time.Minute)
	var changed paletteBody
	if code := send(t, h, http.MethodPatch, "/v1/palettes/"+p.ID, `{"name":"Blue study"}`, tok, &changed); code != http.StatusOK ||
		changed.Name != "Blue study" || len(changed.Tubes) != 2 || !changed.UpdatedAt.Equal(now) {
		t.Errorf("rename: %d %+v", code, changed)
	}
	body := fmt.Sprintf(`{"tubes":[{"item":%q,"role":"main"},{"item":%q,"role":"partner"}]}`, ids[0], ids[5])
	if code := send(t, h, http.MethodPatch, "/v1/palettes/"+p.ID, body, tok, &changed); code != http.StatusOK ||
		changed.Tubes[1].Item != ids[5] || changed.Tubes[1].Role != "partner" {
		t.Errorf("new tubes: %d %+v", code, changed)
	}
	var got paletteBody
	if send(t, h, http.MethodGet, "/v1/palettes/"+p.ID, "", tok, &got); got.Name != "Blue study" || got.Tubes[1].Role != "partner" {
		t.Errorf("not saved: %+v", got)
	}
	// Turning it into a limited palette needs tubes that fit one.
	var e errorBody
	if code := send(t, h, http.MethodPatch, "/v1/palettes/"+p.ID, `{"kind":"limited"}`, tok, &e); code != http.StatusBadRequest {
		t.Errorf("monochrome tubes in a limited palette: %d %+v", code, e)
	}

	if code := send(t, h, http.MethodDelete, "/v1/palettes/"+p.ID, "", tok, nil); code != http.StatusNoContent {
		t.Fatalf("delete: %d", code)
	}
	if code := send(t, h, http.MethodGet, "/v1/palettes/"+p.ID, "", tok, nil); code != http.StatusNotFound {
		t.Errorf("deleted palette: %d", code)
	}
	if code := send(t, h, http.MethodDelete, "/v1/palettes/"+p.ID, "", tok, nil); code != http.StatusNotFound {
		t.Errorf("deleting twice: %d", code)
	}
}

func TestPaletteRules(t *testing.T) {
	h, _, _ := newTestServerWithAccounts(t)
	tok := signUp(t, h, "a@example.com", "correct horse").AccessToken
	ids := artisan(t, 7)
	cobra := testCatalog(t).LineItems("cobra")[0].ID
	tubes := func(role string, items ...string) string {
		parts := make([]string, len(items))
		for i, it := range items {
			parts[i] = fmt.Sprintf(`{"item":%q,"role":%q}`, it, role)
		}
		return strings.Join(parts, ",")
	}
	for _, c := range []struct{ why, body string }{
		{"no name", mono("   ", ids[0], "")},
		{"long name", mono(strings.Repeat("x", 61), ids[0], "")},
		{"no main tube", `{"name":"x","line":"artisan","kind":"monochrome","tubes":[]}`},
		{"two main tubes", `{"name":"x","line":"artisan","kind":"monochrome","tubes":[` + tubes("main", ids[0], ids[1]) + `]}`},
		{"two darkeners", `{"name":"x","line":"artisan","kind":"monochrome","tubes":[` + tubes("main", ids[0]) + "," + tubes("darkener", ids[1], ids[2]) + `]}`},
		{"one-tube limited", `{"name":"x","line":"artisan","kind":"limited","tubes":[` + tubes("main", ids[0]) + `]}`},
		{"seven-tube limited", `{"name":"x","line":"artisan","kind":"limited","tubes":[` + tubes("main", ids...) + `]}`},
		{"darkener in limited", `{"name":"x","line":"artisan","kind":"limited","tubes":[` + tubes("main", ids[0], ids[1]) + "," + tubes("darkener", ids[2]) + `]}`},
		{"same tube twice", `{"name":"x","line":"artisan","kind":"limited","tubes":[` + tubes("main", ids[0], ids[0]) + `]}`},
		{"tube from another line", mono("x", cobra, "")},
		{"unknown line", `{"name":"x","line":"prismacolor","kind":"monochrome","tubes":[` + tubes("main", ids[0]) + `]}`},
		{"unknown kind", `{"name":"x","line":"artisan","kind":"rainbow","tubes":[` + tubes("main", ids[0]) + `]}`},
		{"unknown role", `{"name":"x","line":"artisan","kind":"monochrome","tubes":[` + tubes("white", ids[0]) + `]}`},
		{"missing fields", `{"name":"x"}`},
	} {
		var e errorBody
		if code := send(t, h, http.MethodPost, "/v1/palettes", c.body, tok, &e); code != http.StatusBadRequest || e.Message == "" {
			t.Errorf("%s: %d %+v", c.why, code, e)
		}
	}
}

func TestPalettesBelongToTheirOwner(t *testing.T) {
	h, _, _ := newTestServerWithAccounts(t)
	a := signUp(t, h, "a@example.com", "correct horse").AccessToken
	b := signUp(t, h, "b@example.com", "correct horse").AccessToken
	ids := artisan(t, 1)
	var p paletteBody
	send(t, h, http.MethodPost, "/v1/palettes", mono("Mine", ids[0], ""), a, &p)

	var list struct{ Palettes []paletteBody }
	if send(t, h, http.MethodGet, "/v1/palettes", "", b, &list); len(list.Palettes) != 0 {
		t.Errorf("another account's palettes are listed: %+v", list)
	}
	for _, method := range []string{http.MethodGet, http.MethodPatch, http.MethodDelete} {
		body := ""
		if method == http.MethodPatch {
			body = `{"name":"Theirs now"}`
		}
		if code := send(t, h, method, "/v1/palettes/"+p.ID, body, b, nil); code != http.StatusNotFound {
			t.Errorf("%s another account's palette: %d", method, code)
		}
	}
	for _, c := range []struct{ method, path, body string }{
		{http.MethodGet, "/v1/palettes", ""},
		{http.MethodPost, "/v1/palettes", mono("x", ids[0], "")},
		{http.MethodGet, "/v1/palettes/" + p.ID, ""},
		{http.MethodDelete, "/v1/palettes/" + p.ID, ""},
	} {
		if code := send(t, h, c.method, c.path, c.body, "", nil); code != http.StatusUnauthorized {
			t.Errorf("%s %s signed out: %d", c.method, c.path, code)
		}
	}
}

func TestPaletteLimit(t *testing.T) {
	h, _, _ := newTestServerWithAccounts(t)
	tok := signUp(t, h, "a@example.com", "correct horse").AccessToken
	id := artisan(t, 1)[0]
	for i := 0; i < store.MaxPalettes; i++ {
		if code := send(t, h, http.MethodPost, "/v1/palettes", mono(fmt.Sprintf("p%d", i), id, ""), tok, nil); code != http.StatusCreated {
			t.Fatalf("palette %d: %d", i+1, code)
		}
	}
	var e errorBody
	if code := send(t, h, http.MethodPost, "/v1/palettes", mono("one more", id, ""), tok, &e); code != http.StatusBadRequest ||
		!strings.Contains(e.Message, "up to 200") {
		t.Errorf("past the limit: %d %+v", code, e)
	}
}
