package auth

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"net/mail"
	"strings"
	"unicode"
	"unicode/utf8"
)

// Input rules. Passwords follow NIST SP 800-63B: a minimum length, a generous maximum and no
// rules about which kinds of characters they hold.
const (
	MinPassword    = 8
	MaxPassword    = 128
	MaxEmail       = 254
	MaxDisplayName = 60
)

// A RuleError says which input broke a rule, in words fit to show the person.
type RuleError struct{ Message string }

func (e *RuleError) Error() string { return e.Message }

func rule(msg string) error { return &RuleError{msg} }

// IsRuleError reports whether err is a RuleError.
func IsRuleError(err error) bool {
	var r *RuleError
	return errors.As(err, &r)
}

// NormalizeEmail trims the address and lowercases it, and checks it looks like one plain address.
func NormalizeEmail(email string) (string, error) {
	email = strings.ToLower(strings.TrimSpace(email))
	if email == "" {
		return "", rule("Enter an email address.")
	}
	if len(email) > MaxEmail {
		return "", rule("That email address is too long.")
	}
	a, err := mail.ParseAddress(email)
	if err != nil || a.Address != email || a.Name != "" {
		return "", rule("That doesn't look like an email address.")
	}
	at := strings.LastIndexByte(email, '@')
	if at < 1 || !strings.Contains(email[at+1:], ".") {
		return "", rule("That doesn't look like an email address.")
	}
	return email, nil
}

// CheckPassword checks a new password's length, counted in characters.
func CheckPassword(password string) error {
	if !utf8.ValidString(password) {
		return rule("The password has characters that can't be read.")
	}
	switch n := utf8.RuneCountInString(password); {
	case n < MinPassword:
		return rule("Use a password of at least 8 characters.")
	case n > MaxPassword:
		return rule("Use a password of at most 128 characters.")
	}
	return nil
}

// CleanDisplayName trims the name and checks its length and characters.
func CleanDisplayName(name string) (string, error) {
	name = strings.TrimSpace(name)
	if !utf8.ValidString(name) || strings.IndexFunc(name, unicode.IsControl) >= 0 {
		return "", rule("The name has characters that aren't allowed.")
	}
	if utf8.RuneCountInString(name) > MaxDisplayName {
		return "", rule("Use a name of at most 60 characters.")
	}
	return name, nil
}

// NewToken returns a random token with 130 bits of entropy, safe to put in a header.
func NewToken() string { return rand.Text() }

// NewID returns a random id for a row.
func NewID() string { return rand.Text() }

// HashToken returns the hex SHA-256 of a token, which is what the database keeps. Tokens are
// random and long, so a fast hash is enough.
func HashToken(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}
