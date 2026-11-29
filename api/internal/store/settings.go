package store

import (
	"context"
	"database/sql"
	"errors"
	"time"
)

// Settings are an account's study defaults.
type Settings struct {
	UserID    string
	Line      string
	Medium    string
	Remember  bool
	Palette   string
	Paint     string
	UpdatedAt time.Time
}

// SettingsFor returns the account's saved settings, or ErrNotFound if it never saved any.
func (s *Store) SettingsFor(ctx context.Context, userID string) (Settings, error) {
	st := Settings{UserID: userID}
	var remember int
	var updated string
	err := s.DB.QueryRowContext(ctx,
		`SELECT line_id, medium, remember, palette, paint_id, updated_at FROM user_settings WHERE user_id = ?`,
		userID).Scan(&st.Line, &st.Medium, &remember, &st.Palette, &st.Paint, &updated)
	if errors.Is(err, sql.ErrNoRows) {
		return st, ErrNotFound
	} else if err != nil {
		return st, err
	}
	st.Remember = remember != 0
	st.UpdatedAt, err = parseTime(updated)
	return st, err
}

// SaveSettings stores the account's settings, replacing any it had.
func (s *Store) SaveSettings(ctx context.Context, st Settings) error {
	remember := 0
	if st.Remember {
		remember = 1
	}
	_, err := s.DB.ExecContext(ctx, `INSERT INTO user_settings
		(user_id, line_id, medium, remember, palette, paint_id, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
		ON CONFLICT (user_id) DO UPDATE SET line_id = excluded.line_id, medium = excluded.medium,
			remember = excluded.remember, palette = excluded.palette, paint_id = excluded.paint_id,
			updated_at = excluded.updated_at`,
		st.UserID, st.Line, st.Medium, remember, st.Palette, st.Paint, fmtTime(st.UpdatedAt))
	return err
}

// SetDisplayName changes an account's display name.
func (s *Store) SetDisplayName(ctx context.Context, userID, name string) error {
	r, err := s.DB.ExecContext(ctx, `UPDATE users SET display_name = ? WHERE id = ?`, name, userID)
	if err != nil {
		return err
	}
	if n, _ := r.RowsAffected(); n == 0 {
		return ErrNotFound
	}
	return nil
}
