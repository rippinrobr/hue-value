package store

import (
	"context"
	"database/sql"
	"errors"
	"time"
)

// PasswordReset is an emailed reset link. The token itself is never stored, only its hash.
type PasswordReset struct {
	ID        string
	UserID    string
	TokenHash string
	ExpiresAt time.Time
	CreatedAt time.Time
}

// CreatePasswordReset records a reset link, replacing any earlier one for the same account,
// so only the newest emailed link works.
func (s *Store) CreatePasswordReset(ctx context.Context, r PasswordReset) error {
	tx, err := s.DB.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.ExecContext(ctx, `DELETE FROM password_resets WHERE user_id = ?`, r.UserID); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx,
		`INSERT INTO password_resets (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)`,
		r.ID, r.UserID, r.TokenHash, fmtTime(r.ExpiresAt), fmtTime(r.CreatedAt)); err != nil {
		return err
	}
	return tx.Commit()
}

// ResetPassword uses up the unexpired reset link with tokenHash: it sets the account's
// password hash and signs out every session, all in one transaction. It returns the account's
// id, or ErrNotFound if the link is wrong, used or expired.
func (s *Store) ResetPassword(ctx context.Context, tokenHash, passwordHash string, now time.Time) (string, error) {
	tx, err := s.DB.BeginTx(ctx, nil)
	if err != nil {
		return "", err
	}
	defer tx.Rollback()
	var userID string
	err = tx.QueryRowContext(ctx,
		`DELETE FROM password_resets WHERE token_hash = ? AND expires_at > ? RETURNING user_id`,
		tokenHash, fmtTime(now)).Scan(&userID)
	if errors.Is(err, sql.ErrNoRows) {
		return "", ErrNotFound
	} else if err != nil {
		return "", err
	}
	if _, err := tx.ExecContext(ctx, `UPDATE users SET password_hash = ? WHERE id = ?`, passwordHash, userID); err != nil {
		return "", err
	}
	if _, err := tx.ExecContext(ctx, `DELETE FROM sessions WHERE user_id = ?`, userID); err != nil {
		return "", err
	}
	if _, err := tx.ExecContext(ctx, `DELETE FROM password_resets WHERE user_id = ?`, userID); err != nil {
		return "", err
	}
	return userID, tx.Commit()
}

// DeleteExpiredPasswordResets removes reset links that have run out.
func (s *Store) DeleteExpiredPasswordResets(ctx context.Context, now time.Time) (int64, error) {
	r, err := s.DB.ExecContext(ctx, `DELETE FROM password_resets WHERE expires_at <= ?`, fmtTime(now))
	if err != nil {
		return 0, err
	}
	return r.RowsAffected()
}
