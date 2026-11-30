package store

import (
	"context"
	"database/sql"
	"errors"
	"time"
)

// PaletteTube is one tube in a palette and its role.
type PaletteTube struct {
	Item string
	Role string
}

// Palette is a saved palette.
type Palette struct {
	ID        string
	OwnerID   string
	Name      string
	Line      string
	Kind      string
	IsPublic  bool
	Tubes     []PaletteTube
	CreatedAt time.Time
	UpdatedAt time.Time
}

// MaxPalettes is how many palettes one account can keep.
const MaxPalettes = 200

// ErrTooMany means the account already has MaxPalettes palettes.
var ErrTooMany = errors.New("too many palettes")

const paletteColumns = `id, owner_id, name, line_id, kind, is_public, created_at, updated_at`

type rowScanner interface{ Scan(...any) error }

func scanPalette(row rowScanner) (Palette, error) {
	var p Palette
	var public int
	var created, updated string
	if err := row.Scan(&p.ID, &p.OwnerID, &p.Name, &p.Line, &p.Kind, &public, &created, &updated); err != nil {
		return p, err
	}
	p.IsPublic = public != 0
	var err error
	if p.CreatedAt, err = parseTime(created); err != nil {
		return p, err
	}
	p.UpdatedAt, err = parseTime(updated)
	return p, err
}

// tubes fills in each palette's tubes, in their saved order.
func (s *Store) tubes(ctx context.Context, palettes []Palette) error {
	for i := range palettes {
		rows, err := s.DB.QueryContext(ctx,
			`SELECT item_id, role FROM palette_items WHERE palette_id = ? ORDER BY sort`, palettes[i].ID)
		if err != nil {
			return err
		}
		palettes[i].Tubes = []PaletteTube{}
		for rows.Next() {
			var t PaletteTube
			if err := rows.Scan(&t.Item, &t.Role); err != nil {
				rows.Close()
				return err
			}
			palettes[i].Tubes = append(palettes[i].Tubes, t)
		}
		rows.Close()
		if err := rows.Err(); err != nil {
			return err
		}
	}
	return nil
}

// PalettesOf lists an account's palettes, the most recently changed first.
func (s *Store) PalettesOf(ctx context.Context, ownerID string) ([]Palette, error) {
	rows, err := s.DB.QueryContext(ctx,
		`SELECT `+paletteColumns+` FROM palettes WHERE owner_id = ? ORDER BY updated_at DESC, id`, ownerID)
	if err != nil {
		return nil, err
	}
	list := []Palette{}
	for rows.Next() {
		p, err := scanPalette(rows)
		if err != nil {
			rows.Close()
			return nil, err
		}
		list = append(list, p)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return list, s.tubes(ctx, list)
}

// PaletteOf returns one of an account's palettes, or ErrNotFound if it has no palette with
// that id. Another account's palette is not found either.
func (s *Store) PaletteOf(ctx context.Context, ownerID, id string) (Palette, error) {
	p, err := scanPalette(s.DB.QueryRowContext(ctx,
		`SELECT `+paletteColumns+` FROM palettes WHERE id = ? AND owner_id = ?`, id, ownerID))
	if errors.Is(err, sql.ErrNoRows) {
		return p, ErrNotFound
	} else if err != nil {
		return p, err
	}
	list := []Palette{p}
	err = s.tubes(ctx, list)
	return list[0], err
}

func writeTubes(ctx context.Context, tx *sql.Tx, p Palette) error {
	if _, err := tx.ExecContext(ctx, `DELETE FROM palette_items WHERE palette_id = ?`, p.ID); err != nil {
		return err
	}
	for i, t := range p.Tubes {
		if _, err := tx.ExecContext(ctx,
			`INSERT INTO palette_items (palette_id, item_id, role, sort) VALUES (?, ?, ?, ?)`,
			p.ID, t.Item, t.Role, i); err != nil {
			return err
		}
	}
	return nil
}

// CreatePalette saves a new palette and its tubes, or returns ErrTooMany.
func (s *Store) CreatePalette(ctx context.Context, p Palette) error {
	tx, err := s.DB.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var n int
	if err := tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM palettes WHERE owner_id = ?`, p.OwnerID).Scan(&n); err != nil {
		return err
	}
	if n >= MaxPalettes {
		return ErrTooMany
	}
	if _, err := tx.ExecContext(ctx, `INSERT INTO palettes
		(id, owner_id, name, line_id, kind, is_public, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
		p.ID, p.OwnerID, p.Name, p.Line, p.Kind, fmtTime(p.CreatedAt), fmtTime(p.UpdatedAt)); err != nil {
		return err
	}
	if err := writeTubes(ctx, tx, p); err != nil {
		return err
	}
	return tx.Commit()
}

// UpdatePalette replaces a palette's name, line, kind and tubes, or returns ErrNotFound.
func (s *Store) UpdatePalette(ctx context.Context, p Palette) error {
	tx, err := s.DB.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	r, err := tx.ExecContext(ctx, `UPDATE palettes SET name = ?, line_id = ?, kind = ?, updated_at = ?
		WHERE id = ? AND owner_id = ?`, p.Name, p.Line, p.Kind, fmtTime(p.UpdatedAt), p.ID, p.OwnerID)
	if err != nil {
		return err
	}
	if n, _ := r.RowsAffected(); n == 0 {
		return ErrNotFound
	}
	if err := writeTubes(ctx, tx, p); err != nil {
		return err
	}
	return tx.Commit()
}

// DeletePalette deletes one of an account's palettes, or returns ErrNotFound.
func (s *Store) DeletePalette(ctx context.Context, ownerID, id string) error {
	r, err := s.DB.ExecContext(ctx, `DELETE FROM palettes WHERE id = ? AND owner_id = ?`, id, ownerID)
	if err != nil {
		return err
	}
	if n, _ := r.RowsAffected(); n == 0 {
		return ErrNotFound
	}
	return nil
}
