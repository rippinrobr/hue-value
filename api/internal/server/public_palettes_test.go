package server

import (
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"slices"
	"sort"
	"strings"
	"testing"
	"time"

	"github.com/rippinrobr/hue-value/api/internal/store"
)

type publicListBody struct {
	Palettes []struct {
		ID, Name, Line, Kind, Author string
		Tubes                        []struct{ Item, Role, Name, Code string }
		UpdatedAt                    time.Time
	}
	Next string
}

func names(p publicListBody) []string {
	out := []string{}
	for _, x := range p.Palettes {
		out = append(out, x.Name)
	}
	return out
}

func limitedBody(name string, public bool, items ...string) string {
	tubes := ""
	for i, it := range items {
		if i > 0 {
			tubes += ","
		}
		tubes += fmt.Sprintf(`{"item":%q,"role":"main"}`, it)
	}
	return fmt.Sprintf(`{"name":%q,"line":"artisan","kind":"limited","isPublic":%t,"tubes":[%s]}`, name, public, tubes)
}

func TestPublicPalettes(t *testing.T) {
	h, acct, _ := newTestServerWithAccounts(t)
	now := time.Date(2026, 12, 4, 12, 0, 0, 0, time.UTC)
	acct.now = func() time.Time { return now }
	owner := signUp(t, h, "a@example.com", "correct horse")
	a := owner.AccessToken
	b := signUp(t, h, "b@example.com", "correct horse").AccessToken
	ids := artisan(t, 6)

	create := func(tok, body string) paletteBody {
		t.Helper()
		now = now.Add(time.Minute)
		var p paletteBody
		if code := send(t, h, http.MethodPost, "/v1/palettes", body, tok, &p); code != http.StatusCreated {
			t.Fatalf("create: %d %+v", code, p)
		}
		return p
	}
	list := func(query string) (publicListBody, int) {
		t.Helper()
		var page publicListBody
		code := send(t, h, http.MethodGet, "/v1/palettes/public"+query, "", "", &page)
		return page, code
	}

	shared := create(a, limitedBody("Earthy 100%", true, ids[0], ids[1]))
	if !shared.IsPublic {
		t.Errorf("made public on creation: %+v", shared)
	}
	private := create(a, mono("Private study", ids[2], ""))
	if private.IsPublic {
		t.Errorf("private when isPublic is left out: %+v", private)
	}

	// Anyone can list, signed in or not; only public palettes show, by the owner's name only.
	page, code := list("")
	if code != http.StatusOK || len(page.Palettes) != 1 || page.Palettes[0].ID != shared.ID || page.Next != "" {
		t.Fatalf("public list: %d %+v", code, page)
	}
	got := page.Palettes[0]
	if got.Author != "Rob" || len(got.Tubes) != 2 || got.Tubes[0].Name == "" || got.Tubes[0].Code == "" {
		t.Errorf("public palette: %+v", got)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/v1/palettes/public", nil))
	if raw := rec.Body.String(); strings.Contains(raw, owner.User.Email) || strings.Contains(raw, owner.User.ID) {
		t.Errorf("the owner's email or id is shown: %s", raw)
	}

	// Made private, it drops out; a change that leaves isPublic out keeps it as it is.
	now = now.Add(time.Minute)
	if code := send(t, h, http.MethodPatch, "/v1/palettes/"+shared.ID, `{"isPublic":false}`, a, nil); code != http.StatusOK {
		t.Fatalf("make private: %d", code)
	}
	if page, _ := list(""); len(page.Palettes) != 0 {
		t.Errorf("private again, still listed: %+v", page)
	}
	send(t, h, http.MethodPatch, "/v1/palettes/"+shared.ID, `{"isPublic":true}`, a, nil)
	var renamed paletteBody
	send(t, h, http.MethodPatch, "/v1/palettes/"+shared.ID, `{"name":"Earthy 100%"}`, a, &renamed)
	if !renamed.IsPublic {
		t.Errorf("a change without isPublic made it private: %+v", renamed)
	}

	// Paging: newest change first, each palette once, even when palettes changed at the same
	// moment are split across a page break. Ties come in id order.
	var older []string
	for i := range 4 {
		p := create(b, limitedBody(fmt.Sprintf("Page %d", i), true, ids[3], ids[4]))
		older = append([]string{p.ID}, older...)
	}
	// Three ties at a later moment come first, so with two to a page the third starts page two.
	same := now.Add(time.Minute)
	now = same
	acct.now = func() time.Time { return same }
	var ties []string
	for i := range 3 {
		var p paletteBody
		send(t, h, http.MethodPost, "/v1/palettes", limitedBody(fmt.Sprintf("Tie %d", i), true, ids[i], ids[5]), b, &p)
		ties = append(ties, p.ID)
	}
	sort.Strings(ties)
	acct.now = func() time.Time { return now }
	seen := map[string]bool{}
	var order []string
	cursor := ""
	pages := 0
	for {
		pages++
		page, code := list("?limit=2&cursor=" + url.QueryEscape(cursor))
		if code != http.StatusOK || pages > 6 {
			t.Fatalf("page %d: %d %+v", pages, code, page)
		}
		for _, p := range page.Palettes {
			if seen[p.ID] {
				t.Errorf("%s listed twice", p.Name)
			}
			seen[p.ID] = true
			order = append(order, p.ID)
		}
		if page.Next == "" {
			break
		}
		cursor = page.Next
	}
	// Eight palettes fill four pages exactly, and the last one says no more follow.
	if pages != 4 {
		t.Errorf("pages: %d, want 4", pages)
	}
	want := append(append(ties, older...), shared.ID)
	if fmt.Sprint(order) != fmt.Sprint(want) {
		t.Errorf("pages in order, newest first, ties by id:\n got %v\nwant %v", order, want)
	}
	all, _ := list("")
	if len(all.Palettes) != 8 || all.Next != "" {
		t.Errorf("default page: %d palettes, next %q", len(all.Palettes), all.Next)
	}

	// Filters: a name, matched literally and ignoring case, a line and a kind.
	if page, _ := list("?q=" + url.QueryEscape("earthy 100%")); len(page.Palettes) != 1 {
		t.Errorf("name search: %v", names(page))
	}
	if page, _ := list("?q=" + url.QueryEscape("y 1_0")); len(page.Palettes) != 0 {
		t.Errorf("_ matched as a wildcard: %v", names(page))
	}
	if page, _ := list("?q=%25"); len(page.Palettes) != 1 || page.Palettes[0].Name != "Earthy 100%" {
		t.Errorf("%% matched as a wildcard: %v", names(page))
	}
	if page, _ := list("?q=" + url.QueryEscape("   ")); len(page.Palettes) != 8 {
		t.Errorf("a blank search narrows the list: %v", names(page))
	}
	if page, _ := list("?line=cobra"); len(page.Palettes) != 0 {
		t.Errorf("line filter: %v", names(page))
	}
	if page, _ := list("?kind=monochrome"); len(page.Palettes) != 0 {
		t.Errorf("kind filter: %v", names(page))
	}
	// With a public monochrome palette, each filter keeps just what matches.
	now = now.Add(time.Minute)
	if code := send(t, h, http.MethodPatch, "/v1/palettes/"+private.ID, `{"isPublic":true}`, a, nil); code != http.StatusOK {
		t.Fatalf("make public: %d", code)
	}
	if page, _ := list("?line=artisan"); len(page.Palettes) != 9 {
		t.Errorf("line filter keeps its own line: %v", names(page))
	}
	if page, _ := list("?kind=monochrome"); len(page.Palettes) != 1 || page.Palettes[0].ID != private.ID {
		t.Errorf("monochrome filter: %v", names(page))
	}
	if page, _ := list("?kind=limited"); len(page.Palettes) != 8 || slices.Contains(names(page), "Private study") {
		t.Errorf("limited filter: %v", names(page))
	}
	if page, code := list("?line=&kind="); code != http.StatusOK || len(page.Palettes) != 9 {
		t.Errorf("a blank line or kind narrows the list: %d %v", code, names(page))
	}

	for _, q := range []string{"?q=" + strings.Repeat("a", 61), "?limit=0", "?limit=51", "?cursor=nonsense", "?line=nope", "?kind=both"} {
		if _, code := list(q); code != http.StatusBadRequest {
			t.Errorf("%s: %d, want 400", q, code)
		}
	}
}

func TestCopyPalette(t *testing.T) {
	h, acct, _ := newTestServerWithAccounts(t)
	now := time.Date(2026, 12, 4, 12, 0, 0, 0, time.UTC)
	acct.now = func() time.Time { return now }
	owner := signUp(t, h, "a@example.com", "correct horse")
	a := owner.AccessToken
	b := signUp(t, h, "b@example.com", "correct horse").AccessToken
	ids := artisan(t, 3)

	var shared, private paletteBody
	send(t, h, http.MethodPost, "/v1/palettes", limitedBody("Shared", true, ids[0], ids[1]), a, &shared)
	send(t, h, http.MethodPost, "/v1/palettes", mono("Mine only", ids[2], ""), a, &private)

	var copied struct {
		paletteBody
		CopiedFrom *string `json:"copiedFrom"`
	}
	now = now.Add(time.Minute)
	if code := send(t, h, http.MethodPost, "/v1/palettes/"+shared.ID+"/copy", "", b, &copied); code != http.StatusCreated {
		t.Fatalf("copy a public palette: %d", code)
	}
	if copied.ID == shared.ID || copied.Name != "Shared" || copied.IsPublic ||
		copied.CopiedFrom == nil || *copied.CopiedFrom != shared.ID || !copied.UpdatedAt.Equal(now) {
		t.Errorf("copy: %+v", copied)
	}
	tubes := func(p paletteBody) string {
		out := ""
		for _, t := range p.Tubes {
			out += t.Item + ":" + t.Role + " "
		}
		return out
	}
	if got, want := tubes(copied.paletteBody), tubes(shared); len(copied.Tubes) != 2 || got != want {
		t.Errorf("copied tubes: %s, want %s", got, want)
	}
	var mine struct{ Palettes []paletteBody }
	if send(t, h, http.MethodGet, "/v1/palettes", "", b, &mine); len(mine.Palettes) != 1 || mine.Palettes[0].ID != copied.ID {
		t.Errorf("the copy is the copier's: %+v", mine)
	}

	// Changing the copy leaves the original alone.
	send(t, h, http.MethodPatch, "/v1/palettes/"+copied.ID, `{"name":"My version"}`, b, nil)
	var original paletteBody
	if send(t, h, http.MethodGet, "/v1/palettes/"+shared.ID, "", a, &original); original.Name != "Shared" {
		t.Errorf("original changed: %+v", original)
	}

	if code := send(t, h, http.MethodPost, "/v1/palettes/"+private.ID+"/copy", "", b, nil); code != http.StatusNotFound {
		t.Errorf("someone else's private palette: %d, want 404", code)
	}
	if code := send(t, h, http.MethodPost, "/v1/palettes/"+private.ID+"/copy", "", a, nil); code != http.StatusCreated {
		t.Errorf("a copy of your own private palette: %d, want 201", code)
	}
	if code := send(t, h, http.MethodPost, "/v1/palettes/"+shared.ID+"/copy", "", "", nil); code != http.StatusUnauthorized {
		t.Errorf("signed out: %d, want 401", code)
	}
	if code := send(t, h, http.MethodPost, "/v1/palettes/nope/copy", "", b, nil); code != http.StatusNotFound {
		t.Errorf("no such palette: %d, want 404", code)
	}

	// At the limit, a copy is turned away like any new palette. b has one already, the copy.
	for n := 1; n < store.MaxPalettes; n++ {
		if code := send(t, h, http.MethodPost, "/v1/palettes", mono(fmt.Sprintf("Filler %d", n), ids[2], ""), b, nil); code != http.StatusCreated {
			t.Fatalf("filler %d: %d", n, code)
		}
	}
	if code := send(t, h, http.MethodPost, "/v1/palettes/"+shared.ID+"/copy", "", b, nil); code != http.StatusBadRequest {
		t.Errorf("a copy past the limit: %d, want 400", code)
	}

	// Once the original is deleted, the copy stays and no longer points at it.
	send(t, h, http.MethodDelete, "/v1/palettes/"+shared.ID, "", a, nil)
	copied.CopiedFrom = nil
	if send(t, h, http.MethodGet, "/v1/palettes/"+copied.ID, "", b, &copied); copied.CopiedFrom != nil || copied.Name != "My version" {
		t.Errorf("after the original went: %+v", copied)
	}

	// A copy whose original goes while it's being made is not found, rather than failing.
	late := store.Palette{ID: "late", OwnerID: owner.User.ID, Name: "Late", Line: "artisan", Kind: "monochrome",
		CopiedFrom: shared.ID, CreatedAt: now, UpdatedAt: now}
	if err := acct.db.CreatePalette(t.Context(), late); !errors.Is(err, store.ErrNotFound) {
		t.Errorf("copy of a deleted palette: %v, want ErrNotFound", err)
	}
}
