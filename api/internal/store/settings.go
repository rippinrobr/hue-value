package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"time"
)

// Settings are an account's study defaults.
type Settings struct {
	UserID   string
	Line     string
	Medium   string
	Remember bool
	Palette  string
	Paint    string
	// HiddenLines are the product lines the account chose not to see, in catalog order.
	HiddenLines []string
	UpdatedAt   time.Time
}

// SettingsFor returns the account's saved settings, or ErrNotFound if it never saved any.
func (s *Store) SettingsFor(ctx context.Context, userID string) (Settings, error) {
	st := Settings{UserID: userID}
	var remember int
	var updated, hidden string
	err := s.DB.QueryRowContext(ctx,
		`SELECT line_id, medium, remember, palette, paint_id, hidden_lines, updated_at FROM user_settings WHERE user_id = ?`,
		userID).Scan(&st.Line, &st.Medium, &remember, &st.Palette, &st.Paint, &hidden, &updated)
	if errors.Is(err, sql.ErrNoRows) {
		return st, ErrNotFound
	} else if err != nil {
		return st, err
	}
	st.Remember = remember != 0
	if err := json.Unmarshal([]byte(hidden), &st.HiddenLines); err != nil {
		return st, err
	}
	st.UpdatedAt, err = parseTime(updated)
	return st, err
}

// SaveSettings stores the account's settings, replacing any it had.
func (s *Store) SaveSettings(ctx context.Context, st Settings) error {
	remember := 0
	if st.Remember {
		remember = 1
	}
	hidden := st.HiddenLines
	if hidden == nil {
		hidden = []string{}
	}
	hiddenJSON, err := json.Marshal(hidden)
	if err != nil {
		return err
	}
	_, err = s.DB.ExecContext(ctx, `INSERT INTO user_settings
		(user_id, line_id, medium, remember, palette, paint_id, hidden_lines, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
		ON CONFLICT (user_id) DO UPDATE SET line_id = excluded.line_id, medium = excluded.medium,
			remember = excluded.remember, palette = excluded.palette, paint_id = excluded.paint_id,
			hidden_lines = excluded.hidden_lines, updated_at = excluded.updated_at`,
		st.UserID, st.Line, st.Medium, remember, st.Palette, st.Paint, string(hiddenJSON), fmtTime(st.UpdatedAt))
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
