package store

import (
	"context"
	"database/sql"
	"errors"
	"time"
)

// Study is a saved study's record. Settings and Mixes are the app's JSON, kept as sent.
type Study struct {
	OwnerID   string
	ID        string
	Name      string
	Title     string
	Medium    string
	Line      string
	Settings  string
	Mixes     string
	SavedAt   time.Time
	CreatedAt time.Time
	UpdatedAt time.Time
}

// MaxStudies is how many studies one account can keep.
const MaxStudies = 500

const studyColumns = `owner_id, id, name, title, medium, line_id, settings, mixes, saved_at, created_at, updated_at`

func scanStudy(row rowScanner) (Study, error) {
	var st Study
	var saved, created, updated string
	if err := row.Scan(&st.OwnerID, &st.ID, &st.Name, &st.Title, &st.Medium, &st.Line, &st.Settings,
		&st.Mixes, &saved, &created, &updated); err != nil {
		return st, err
	}
	var err error
	if st.SavedAt, err = parseTime(saved); err != nil {
		return st, err
	}
	if st.CreatedAt, err = parseTime(created); err != nil {
		return st, err
	}
	st.UpdatedAt, err = parseTime(updated)
	return st, err
}

// StudiesOf lists an account's studies, the most recently saved first.
func (s *Store) StudiesOf(ctx context.Context, ownerID string) ([]Study, error) {
	rows, err := s.DB.QueryContext(ctx,
		`SELECT `+studyColumns+` FROM studies WHERE owner_id = ? ORDER BY saved_at DESC, id`, ownerID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	list := []Study{}
	for rows.Next() {
		st, err := scanStudy(rows)
		if err != nil {
			return nil, err
		}
		list = append(list, st)
	}
	return list, rows.Err()
}

// StudyOf returns one of an account's studies, or ErrNotFound.
func (s *Store) StudyOf(ctx context.Context, ownerID, id string) (Study, error) {
	st, err := scanStudy(s.DB.QueryRowContext(ctx,
		`SELECT `+studyColumns+` FROM studies WHERE owner_id = ? AND id = ?`, ownerID, id))
	if errors.Is(err, sql.ErrNoRows) {
		return st, ErrNotFound
	}
	return st, err
}

// SaveStudy stores a study and returns it as the account now holds it. When the account
// already has a later save of the study, that one is kept and returned. A new study past
// MaxStudies returns ErrTooMany.
func (s *Store) SaveStudy(ctx context.Context, st Study) (Study, error) {
	tx, err := s.DB.BeginTx(ctx, nil)
	if err != nil {
		return st, err
	}
	defer tx.Rollback()
	held, err := scanStudy(tx.QueryRowContext(ctx,
		`SELECT `+studyColumns+` FROM studies WHERE owner_id = ? AND id = ?`, st.OwnerID, st.ID))
	switch {
	case errors.Is(err, sql.ErrNoRows):
		var n int
		if err := tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM studies WHERE owner_id = ?`, st.OwnerID).Scan(&n); err != nil {
			return st, err
		}
		if n >= MaxStudies {
			return st, ErrTooMany
		}
		if _, err := tx.ExecContext(ctx, `INSERT INTO studies (`+studyColumns+`)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			st.OwnerID, st.ID, st.Name, st.Title, st.Medium, st.Line, st.Settings, st.Mixes,
			fmtTime(st.SavedAt), fmtTime(st.CreatedAt), fmtTime(st.UpdatedAt)); err != nil {
			return st, err
		}
	case err != nil:
		return st, err
	case held.SavedAt.After(st.SavedAt):
		return held, nil
	default:
		st.CreatedAt = held.CreatedAt
		if _, err := tx.ExecContext(ctx, `UPDATE studies SET name = ?, title = ?, medium = ?, line_id = ?,
			settings = ?, mixes = ?, saved_at = ?, updated_at = ? WHERE owner_id = ? AND id = ?`,
			st.Name, st.Title, st.Medium, st.Line, st.Settings, st.Mixes, fmtTime(st.SavedAt),
			fmtTime(st.UpdatedAt), st.OwnerID, st.ID); err != nil {
			return st, err
		}
	}
	return st, tx.Commit()
}

// DeleteStudy deletes one of an account's studies, or returns ErrNotFound.
func (s *Store) DeleteStudy(ctx context.Context, ownerID, id string) error {
	r, err := s.DB.ExecContext(ctx, `DELETE FROM studies WHERE owner_id = ? AND id = ?`, ownerID, id)
	if err != nil {
		return err
	}
	if n, _ := r.RowsAffected(); n == 0 {
		return ErrNotFound
	}
	return nil
}
