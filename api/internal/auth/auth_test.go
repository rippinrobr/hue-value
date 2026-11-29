package auth

import (
	"context"
	"strings"
	"testing"
	"time"
)

// fast keeps the tests quick; the format and checks are the same as with DefaultParams.
var fast = Params{Memory: 64, Time: 1, Threads: 1}

func TestHashAndCheck(t *testing.T) {
	ctx := context.Background()
	h := NewHasher(fast, 1)
	hash, err := h.Hash(ctx, "correct horse")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(hash, "$argon2id$v=19$m=64,t=1,p=1$") {
		t.Errorf("hash %q", hash)
	}
	if again, _ := h.Hash(ctx, "correct horse"); again == hash {
		t.Error("two hashes of one password match, so the salt isn't random")
	}
	for pw, want := range map[string]bool{"correct horse": true, "correct horsE": false, "": false} {
		if ok, err := h.Check(ctx, pw, hash); err != nil || ok != want {
			t.Errorf("Check(%q) = %v, %v; want %v", pw, ok, err, want)
		}
	}
	// A hash made with other settings still checks, since it carries its own.
	if ok, _ := NewHasher(DefaultParams, 1).Check(ctx, "correct horse", hash); !ok {
		t.Error("a hash made with other settings didn't check")
	}
}

func TestCheckWithoutAHash(t *testing.T) {
	h := NewHasher(fast, 1)
	if ok, err := h.Check(context.Background(), "not a real password", ""); ok || err != nil {
		t.Errorf("an empty hash matched: %v, %v", ok, err)
	}
	if _, err := h.Check(context.Background(), "x", "$bcrypt$nope"); err == nil {
		t.Error("a malformed hash gave no error")
	}
}

func TestHasherHonorsCancel(t *testing.T) {
	h := NewHasher(fast, 1)
	h.slots <- struct{}{} // every slot busy
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err := h.Hash(ctx, "password"); err == nil {
		t.Error("Hash waited for a slot after its context ended")
	}
}

func TestNormalizeEmail(t *testing.T) {
	for in, want := range map[string]string{
		"  Painter@Example.COM ": "painter@example.com",
		"a.b+c@d.co.uk":          "a.b+c@d.co.uk",
	} {
		if got, err := NormalizeEmail(in); err != nil || got != want {
			t.Errorf("NormalizeEmail(%q) = %q, %v", in, got, err)
		}
	}
	for _, in := range []string{"", "painter", "painter@", "@example.com", "painter@localhost",
		"Rob <rob@example.com>", "a@b.com, c@d.com", strings.Repeat("a", 250) + "@b.com"} {
		if _, err := NormalizeEmail(in); !IsRuleError(err) {
			t.Errorf("NormalizeEmail(%q) err %v, want a RuleError", in, err)
		}
	}
}

func TestCheckPassword(t *testing.T) {
	for pw, ok := range map[string]bool{
		"1234567":                 false,
		"12345678":                true,
		"ñandúñandú":              true,
		"短い":                      false,
		strings.Repeat("x", 128):  true,
		strings.Repeat("x", 129):  false,
		strings.Repeat("é", 128):  true, // counted in characters, not bytes
		"bad \xff utf-8 password": false,
	} {
		if err := CheckPassword(pw); (err == nil) != ok {
			t.Errorf("CheckPassword(%q) = %v", pw, err)
		}
	}
}

func TestCleanDisplayName(t *testing.T) {
	if got, err := CleanDisplayName("  Rob  "); err != nil || got != "Rob" {
		t.Errorf("got %q, %v", got, err)
	}
	for _, in := range []string{"tab\there", "line\nbreak", strings.Repeat("x", 61)} {
		if _, err := CleanDisplayName(in); err == nil {
			t.Errorf("CleanDisplayName(%q) allowed", in)
		}
	}
}

func TestTokens(t *testing.T) {
	a, b := NewToken(), NewToken()
	if a == b || len(a) < 26 {
		t.Errorf("tokens %q and %q", a, b)
	}
	if HashToken(a) != HashToken(a) || HashToken(a) == HashToken(b) || len(HashToken(a)) != 64 {
		t.Error("HashToken isn't a stable SHA-256")
	}
}

func TestLimiter(t *testing.T) {
	now := time.Unix(0, 0)
	l := NewLimiter(3, time.Minute)
	l.now = func() time.Time { return now }
	for i := 0; i < 3; i++ {
		if ok, _ := l.Allow("ip"); !ok {
			t.Fatalf("try %d refused", i+1)
		}
	}
	ok, wait := l.Allow("ip")
	if ok || wait != time.Minute {
		t.Fatalf("4th try: %v, wait %v", ok, wait)
	}
	if ok, _ := l.Allow("other"); !ok {
		t.Error("one key's limit applied to another")
	}
	now = now.Add(30 * time.Second)
	if ok, wait := l.Allow("ip"); ok || wait != 30*time.Second {
		t.Errorf("half refilled: %v, wait %v", ok, wait)
	}
	now = now.Add(30 * time.Second)
	if ok, _ := l.Allow("ip"); !ok {
		t.Error("not refilled after a minute")
	}
	l.Reset("ip")
	for i := 0; i < 3; i++ {
		if ok, _ := l.Allow("ip"); !ok {
			t.Fatalf("after Reset, try %d refused", i+1)
		}
	}
	// Buckets left alone until they'd be full are dropped.
	now = now.Add(time.Hour)
	l.Allow("new")
	if _, kept := l.buckets["ip"]; kept {
		t.Error("an idle bucket was kept")
	}
}
