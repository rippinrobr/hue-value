package store

import (
	"context"
	"errors"
	"fmt"
	"io/fs"
	"reflect"
	"testing"
	"time"

	"github.com/rippinrobr/hue-value/api/migrations"
)

func TestUsers(t *testing.T) {
	s, ctx := open(t), context.Background()
	at := time.Date(2026, 11, 29, 12, 0, 0, 123, time.UTC)
	u := User{ID: "u1", Email: "painter@example.com", PasswordHash: "$argon2id$x", DisplayName: "Rob", CreatedAt: at}
	if err := s.CreateUser(ctx, u); err != nil {
		t.Fatal(err)
	}
	dup := u
	dup.ID, dup.Email = "u2", "PAINTER@example.com"
	if err := s.CreateUser(ctx, dup); !errors.Is(err, ErrEmailTaken) {
		t.Errorf("same email, other case: %v", err)
	}
	got, err := s.UserByEmail(ctx, "Painter@Example.com")
	if err != nil || got != u {
		t.Errorf("UserByEmail = %+v, %v", got, err)
	}
	if got, err := s.UserByID(ctx, "u1"); err != nil || got != u {
		t.Errorf("UserByID = %+v, %v", got, err)
	}
	if _, err := s.UserByEmail(ctx, "nobody@example.com"); !errors.Is(err, ErrNotFound) {
		t.Errorf("unknown email: %v", err)
	}
}

func TestSessions(t *testing.T) {
	s, ctx := open(t), context.Background()
	now := time.Date(2026, 11, 29, 12, 0, 0, 0, time.UTC)
	if err := s.CreateUser(ctx, User{ID: "u1", Email: "a@b.co", PasswordHash: "h", CreatedAt: now}); err != nil {
		t.Fatal(err)
	}
	ss := Session{ID: "s1", UserID: "u1", AccessHash: "a1", AccessExpiresAt: now.Add(time.Minute),
		RefreshHash: "r1", RefreshExpiresAt: now.Add(time.Hour), CreatedAt: now}
	if err := s.CreateSession(ctx, ss); err != nil {
		t.Fatal(err)
	}
	if id, user, err := s.SessionByAccess(ctx, "a1", now); err != nil || id != "s1" || user != "u1" {
		t.Errorf("SessionByAccess = %q, %q, %v", id, user, err)
	}
	if _, _, err := s.SessionByAccess(ctx, "a1", now.Add(time.Minute)); !errors.Is(err, ErrNotFound) {
		t.Errorf("expired access token: %v", err)
	}

	next := Session{AccessHash: "a2", AccessExpiresAt: now.Add(2 * time.Minute),
		RefreshHash: "r2", RefreshExpiresAt: now.Add(2 * time.Hour)}
	if id, user, err := s.RotateSession(ctx, "r1", now, next); err != nil || id != "s1" || user != "u1" {
		t.Fatalf("RotateSession = %q, %q, %v", id, user, err)
	}
	if _, _, err := s.RotateSession(ctx, "r1", now, next); !errors.Is(err, ErrNotFound) {
		t.Errorf("a used refresh token rotated again: %v", err)
	}
	if _, _, err := s.SessionByAccess(ctx, "a1", now); !errors.Is(err, ErrNotFound) {
		t.Errorf("the old access token still works: %v", err)
	}
	if _, _, err := s.RotateSession(ctx, "r2", now.Add(2*time.Hour), next); !errors.Is(err, ErrNotFound) {
		t.Errorf("an expired refresh token rotated: %v", err)
	}

	if n, err := s.DeleteExpiredSessions(ctx, now.Add(time.Hour)); err != nil || n != 0 {
		t.Errorf("deleted %d live sessions, %v", n, err)
	}
	if n, err := s.DeleteExpiredSessions(ctx, now.Add(3*time.Hour)); err != nil || n != 1 {
		t.Errorf("deleted %d expired sessions, %v", n, err)
	}

	if err := s.CreateSession(ctx, ss); err != nil {
		t.Fatal(err)
	}
	if err := s.DeleteSession(ctx, "s1"); err != nil {
		t.Fatal(err)
	}
	if _, _, err := s.SessionByAccess(ctx, "a1", now); !errors.Is(err, ErrNotFound) {
		t.Errorf("signed-out session still works: %v", err)
	}
}

func TestStoredTimesSort(t *testing.T) {
	// Text comparison in SQL only works if every stored time has the same width.
	a := fmtTime(time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC))
	b := fmtTime(time.Date(2026, 1, 1, 0, 0, 0, 100, time.UTC))
	if len(a) != len(b) || !(a < b) {
		t.Errorf("%q and %q don't sort", a, b)
	}
}

func TestPasswordResets(t *testing.T) {
	s, ctx := open(t), context.Background()
	now := time.Date(2026, 11, 29, 12, 0, 0, 0, time.UTC)
	if err := s.CreateUser(ctx, User{ID: "u1", Email: "a@b.co", PasswordHash: "old", CreatedAt: now}); err != nil {
		t.Fatal(err)
	}
	if err := s.CreateSession(ctx, Session{ID: "s1", UserID: "u1", AccessHash: "a", AccessExpiresAt: now.Add(time.Hour),
		RefreshHash: "r", RefreshExpiresAt: now.Add(time.Hour), CreatedAt: now}); err != nil {
		t.Fatal(err)
	}
	reset := func(id, hash string) PasswordReset {
		return PasswordReset{ID: id, UserID: "u1", TokenHash: hash, ExpiresAt: now.Add(time.Hour), CreatedAt: now}
	}
	if err := s.CreatePasswordReset(ctx, reset("p1", "t1")); err != nil {
		t.Fatal(err)
	}
	if err := s.CreatePasswordReset(ctx, reset("p2", "t2")); err != nil {
		t.Fatal(err)
	}
	if _, err := s.ResetPassword(ctx, "t1", "new", now); !errors.Is(err, ErrNotFound) {
		t.Errorf("a replaced link worked: %v", err)
	}
	if _, err := s.ResetPassword(ctx, "t2", "new", now.Add(time.Hour)); !errors.Is(err, ErrNotFound) {
		t.Errorf("an expired link worked: %v", err)
	}
	if user, err := s.ResetPassword(ctx, "t2", "new", now); err != nil || user != "u1" {
		t.Fatalf("ResetPassword = %q, %v", user, err)
	}
	if u, _ := s.UserByID(ctx, "u1"); u.PasswordHash != "new" {
		t.Errorf("password hash %q", u.PasswordHash)
	}
	if _, _, err := s.SessionByAccess(ctx, "a", now); !errors.Is(err, ErrNotFound) {
		t.Errorf("a session survived the reset: %v", err)
	}
	if _, err := s.ResetPassword(ctx, "t2", "newer", now); !errors.Is(err, ErrNotFound) {
		t.Errorf("a link worked twice: %v", err)
	}

	if err := s.CreatePasswordReset(ctx, reset("p3", "t3")); err != nil {
		t.Fatal(err)
	}
	if n, err := s.DeleteExpiredPasswordResets(ctx, now.Add(time.Hour)); err != nil || n != 1 {
		t.Errorf("deleted %d expired resets, %v", n, err)
	}
}

func TestSettingsStore(t *testing.T) {
	s, ctx := open(t), context.Background()
	now := time.Date(2026, 11, 29, 12, 0, 0, 0, time.UTC)
	if err := s.CreateUser(ctx, User{ID: "u1", Email: "a@b.co", PasswordHash: "h", CreatedAt: now}); err != nil {
		t.Fatal(err)
	}
	if _, err := s.SettingsFor(ctx, "u1"); !errors.Is(err, ErrNotFound) {
		t.Errorf("settings before any were saved: %v", err)
	}
	st := Settings{UserID: "u1", Line: "cobra", Medium: "acrylic", Remember: true, Palette: "zorn", Paint: "p", HiddenLines: []string{"winton"}, UpdatedAt: now}
	if err := s.SaveSettings(ctx, st); err != nil {
		t.Fatal(err)
	}
	st.Remember, st.Paint, st.HiddenLines, st.UpdatedAt = false, "", []string{"winton", "galeria"}, now.Add(time.Minute)
	if err := s.SaveSettings(ctx, st); err != nil {
		t.Fatal(err)
	}
	if got, err := s.SettingsFor(ctx, "u1"); err != nil || !reflect.DeepEqual(got, st) {
		t.Errorf("SettingsFor = %+v, %v; want %+v", got, err, st)
	}
	if err := s.SetDisplayName(ctx, "u1", "Rob"); err != nil {
		t.Fatal(err)
	}
	if u, _ := s.UserByID(ctx, "u1"); u.DisplayName != "Rob" {
		t.Errorf("display name %q", u.DisplayName)
	}
	if err := s.SetDisplayName(ctx, "nobody", "x"); !errors.Is(err, ErrNotFound) {
		t.Errorf("renaming a missing account: %v", err)
	}
}

// Settings saved before v0.4.0 said "oil" for water-mixable oil; migration 0007 moves them.
func TestOilSettingsBecomeWaterMixable(t *testing.T) {
	s, ctx := open(t), context.Background()
	now := time.Date(2026, 12, 5, 12, 0, 0, 0, time.UTC)
	for i, medium := range []string{"oil", "acrylic"} {
		id := fmt.Sprintf("u%d", i)
		if err := s.CreateUser(ctx, User{ID: id, Email: id + "@b.co", PasswordHash: "h", CreatedAt: now}); err != nil {
			t.Fatal(err)
		}
		if err := s.SaveSettings(ctx, Settings{UserID: id, Line: "artisan", Medium: medium, Palette: "mono", UpdatedAt: now}); err != nil {
			t.Fatal(err)
		}
	}
	sql, err := fs.ReadFile(migrations.FS, "0007_water_mixable_oil.sql")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.DB.ExecContext(ctx, string(sql)); err != nil {
		t.Fatal(err)
	}
	for id, want := range map[string]string{"u0": "water-mixable-oil", "u1": "acrylic"} {
		if got, err := s.SettingsFor(ctx, id); err != nil || got.Medium != want {
			t.Errorf("%s: medium %q, %v; want %q", id, got.Medium, err, want)
		}
	}
}
