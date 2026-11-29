package store

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"modernc.org/sqlite"
	sqlite3 "modernc.org/sqlite/lib"
)

var (
	// ErrNotFound means no row matched.
	ErrNotFound = errors.New("not found")
	// ErrEmailTaken means another account already uses the email address.
	ErrEmailTaken = errors.New("email address already in use")
)

// timeFormat is fixed-width UTC, so times stored as text sort and compare correctly in SQL.
const timeFormat = "2006-01-02T15:04:05.000000000Z"

func fmtTime(t time.Time) string { return t.UTC().Format(timeFormat) }

func parseTime(s string) (time.Time, error) { return time.Parse(timeFormat, s) }

// User is an account.
type User struct {
	ID           string
	Email        string
	PasswordHash string
	DisplayName  string
	CreatedAt    time.Time
}

// Session is one signed-in device. The tokens themselves are never stored, only their hashes.
type Session struct {
	ID               string
	UserID           string
	AccessHash       string
	AccessExpiresAt  time.Time
	RefreshHash      string
	RefreshExpiresAt time.Time
	CreatedAt        time.Time
}

// CreateUser adds an account, or returns ErrEmailTaken.
func (s *Store) CreateUser(ctx context.Context, u User) error {
	_, err := s.DB.ExecContext(ctx,
		`INSERT INTO users (id, email, password_hash, display_name, created_at) VALUES (?, ?, ?, ?, ?)`,
		u.ID, u.Email, u.PasswordHash, u.DisplayName, fmtTime(u.CreatedAt))
	var se *sqlite.Error
	if errors.As(err, &se) && se.Code() == sqlite3.SQLITE_CONSTRAINT_UNIQUE {
		return ErrEmailTaken
	}
	return err
}

const userColumns = `id, email, password_hash, display_name, created_at`

func scanUser(row *sql.Row) (User, error) {
	var u User
	var created string
	err := row.Scan(&u.ID, &u.Email, &u.PasswordHash, &u.DisplayName, &created)
	if errors.Is(err, sql.ErrNoRows) {
		return u, ErrNotFound
	}
	if err != nil {
		return u, err
	}
	u.CreatedAt, err = parseTime(created)
	return u, err
}

// UserByEmail finds an account by email address, ignoring case.
func (s *Store) UserByEmail(ctx context.Context, email string) (User, error) {
	return scanUser(s.DB.QueryRowContext(ctx, `SELECT `+userColumns+` FROM users WHERE email = ?`, email))
}

// UserByID finds an account by id.
func (s *Store) UserByID(ctx context.Context, id string) (User, error) {
	return scanUser(s.DB.QueryRowContext(ctx, `SELECT `+userColumns+` FROM users WHERE id = ?`, id))
}

// CreateSession records a new signed-in session.
func (s *Store) CreateSession(ctx context.Context, ss Session) error {
	_, err := s.DB.ExecContext(ctx, `INSERT INTO sessions
		(id, user_id, access_hash, access_expires_at, refresh_hash, refresh_expires_at, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?)`,
		ss.ID, ss.UserID, ss.AccessHash, fmtTime(ss.AccessExpiresAt),
		ss.RefreshHash, fmtTime(ss.RefreshExpiresAt), fmtTime(ss.CreatedAt))
	return err
}

// RotateSession swaps the session holding the unexpired refresh token oldRefreshHash over to
// next's token hashes and expiry times, and returns the session's id and user id. The swap is
// one statement, so two refreshes racing with the same token can't both succeed.
func (s *Store) RotateSession(ctx context.Context, oldRefreshHash string, now time.Time, next Session) (id, userID string, err error) {
	err = s.DB.QueryRowContext(ctx, `UPDATE sessions
		SET access_hash = ?, access_expires_at = ?, refresh_hash = ?, refresh_expires_at = ?
		WHERE refresh_hash = ? AND refresh_expires_at > ?
		RETURNING id, user_id`,
		next.AccessHash, fmtTime(next.AccessExpiresAt), next.RefreshHash, fmtTime(next.RefreshExpiresAt),
		oldRefreshHash, fmtTime(now)).Scan(&id, &userID)
	if errors.Is(err, sql.ErrNoRows) {
		return "", "", ErrNotFound
	}
	return id, userID, err
}

// SessionByAccess finds the session an unexpired access token belongs to.
func (s *Store) SessionByAccess(ctx context.Context, accessHash string, now time.Time) (id, userID string, err error) {
	err = s.DB.QueryRowContext(ctx,
		`SELECT id, user_id FROM sessions WHERE access_hash = ? AND access_expires_at > ?`,
		accessHash, fmtTime(now)).Scan(&id, &userID)
	if errors.Is(err, sql.ErrNoRows) {
		return "", "", ErrNotFound
	}
	return id, userID, err
}

// DeleteSession signs a session out.
func (s *Store) DeleteSession(ctx context.Context, id string) error {
	_, err := s.DB.ExecContext(ctx, `DELETE FROM sessions WHERE id = ?`, id)
	return err
}

// DeleteExpiredSessions removes sessions whose refresh token has run out.
func (s *Store) DeleteExpiredSessions(ctx context.Context, now time.Time) (int64, error) {
	r, err := s.DB.ExecContext(ctx, `DELETE FROM sessions WHERE refresh_expires_at <= ?`, fmtTime(now))
	if err != nil {
		return 0, err
	}
	return r.RowsAffected()
}
