package store

import (
	"context"
	"database/sql"
	"errors"
	"strings"
	"time"
)

// PaletteTube is one tube in a palette and its role.
type PaletteTube struct {
	Item string
	Role string
}

// Palette is a saved palette.
type Palette struct {
	ID       string
	OwnerID  string
	Name     string
	Line     string
	Kind     string
	IsPublic bool
	// CopiedFrom is the palette this one was copied from, or "" if it wasn't a copy or that
	// palette is gone.
	CopiedFrom string
	Tubes      []PaletteTube
	CreatedAt  time.Time
	UpdatedAt  time.Time
}

// MaxPalettes is how many palettes one account can keep.
const MaxPalettes = 200

// ErrTooMany means the account already has MaxPalettes palettes.
var ErrTooMany = errors.New("too many palettes")

const paletteColumns = `p.id, p.owner_id, p.name, p.line_id, p.kind, p.is_public, p.copied_from_id, p.created_at, p.updated_at`

type rowScanner interface{ Scan(...any) error }

// scanPalette reads a row of paletteColumns, then any extra columns into extra.
func scanPalette(row rowScanner, extra ...any) (Palette, error) {
	var p Palette
	var public int
	var copied sql.NullString
	var created, updated string
	dest := append([]any{&p.ID, &p.OwnerID, &p.Name, &p.Line, &p.Kind, &public, &copied, &created, &updated}, extra...)
	if err := row.Scan(dest...); err != nil {
		return p, err
	}
	p.IsPublic = public != 0
	p.CopiedFrom = copied.String
	var err error
	if p.CreatedAt, err = parseTime(created); err != nil {
		return p, err
	}
	p.UpdatedAt, err = parseTime(updated)
	return p, err
}

// tubes fills in each palette's tubes, in their saved order, with one query.
func (s *Store) tubes(ctx context.Context, palettes ...*Palette) error {
	if len(palettes) == 0 {
		return nil
	}
	byID := make(map[string]*Palette, len(palettes))
	args := make([]any, len(palettes))
	for i, p := range palettes {
		p.Tubes = []PaletteTube{}
		byID[p.ID] = p
		args[i] = p.ID
	}
	rows, err := s.DB.QueryContext(ctx, `SELECT palette_id, item_id, role FROM palette_items
		WHERE palette_id IN (?`+strings.Repeat(", ?", len(palettes)-1)+`) ORDER BY palette_id, sort`, args...)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		var t PaletteTube
		if err := rows.Scan(&id, &t.Item, &t.Role); err != nil {
			return err
		}
		if p := byID[id]; p != nil {
			p.Tubes = append(p.Tubes, t)
		}
	}
	return rows.Err()
}

// PalettesOf lists an account's palettes, the most recently changed first.
func (s *Store) PalettesOf(ctx context.Context, ownerID string) ([]Palette, error) {
	rows, err := s.DB.QueryContext(ctx,
		`SELECT `+paletteColumns+` FROM palettes p WHERE p.owner_id = ? ORDER BY p.updated_at DESC, p.id`, ownerID)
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
	ptrs := make([]*Palette, len(list))
	for i := range list {
		ptrs[i] = &list[i]
	}
	return list, s.tubes(ctx, ptrs...)
}

// PaletteOf returns one of an account's palettes, or ErrNotFound if it has no palette with
// that id. Another account's palette is not found either.
func (s *Store) PaletteOf(ctx context.Context, ownerID, id string) (Palette, error) {
	p, err := scanPalette(s.DB.QueryRowContext(ctx,
		`SELECT `+paletteColumns+` FROM palettes p WHERE p.id = ? AND p.owner_id = ?`, id, ownerID))
	if errors.Is(err, sql.ErrNoRows) {
		return p, ErrNotFound
	} else if err != nil {
		return p, err
	}
	err = s.tubes(ctx, &p)
	return p, err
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

// visibleTo is the rule for which palettes an account may see and copy: its own, and any
// public one. It holds one ?: pass the account's id at the place visibleTo has in the query.
const visibleTo = `(p.owner_id = ? OR p.is_public = 1)`

// CreatePalette saves a new palette and its tubes, or returns ErrTooMany. For a copy, it
// returns ErrNotFound if the palette it copies is gone, or is no longer the owner's or public.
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
	if p.CopiedFrom != "" {
		err := tx.QueryRowContext(ctx, `SELECT 1 FROM palettes p WHERE p.id = ? AND `+visibleTo,
			p.CopiedFrom, p.OwnerID).Scan(new(int))
		if errors.Is(err, sql.ErrNoRows) {
			return ErrNotFound
		} else if err != nil {
			return err
		}
	}
	if _, err := tx.ExecContext(ctx, `INSERT INTO palettes
		(id, owner_id, name, line_id, kind, is_public, copied_from_id, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		p.ID, p.OwnerID, p.Name, p.Line, p.Kind, boolInt(p.IsPublic), nullable(p.CopiedFrom),
		fmtTime(p.CreatedAt), fmtTime(p.UpdatedAt)); err != nil {
		return err
	}
	if err := writeTubes(ctx, tx, p); err != nil {
		return err
	}
	return tx.Commit()
}

// UpdatePalette replaces a palette's name, line, kind, tubes and whether it's public, or
// returns ErrNotFound.
func (s *Store) UpdatePalette(ctx context.Context, p Palette) error {
	tx, err := s.DB.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	r, err := tx.ExecContext(ctx, `UPDATE palettes SET name = ?, line_id = ?, kind = ?, is_public = ?,
		updated_at = ? WHERE id = ? AND owner_id = ?`,
		p.Name, p.Line, p.Kind, boolInt(p.IsPublic), fmtTime(p.UpdatedAt), p.ID, p.OwnerID)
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

func boolInt(b bool) int {
	if b {
		return 1
	}
	return 0
}

func nullable(s string) any {
	if s == "" {
		return nil
	}
	return s
}

// PublicPalette is a public palette with its owner's display name.
type PublicPalette struct {
	Palette
	Author string
}

// PageMark marks a place in the list of public palettes: the last palette of a page.
type PageMark struct {
	UpdatedAt time.Time
	ID        string
}

// PublicQuery narrows and pages the public palettes. After, when set, marks the last palette
// of the previous page.
type PublicQuery struct {
	Name  string
	Line  string
	Kind  string
	Limit int
	After *PageMark
}

// likeEscape makes s match literally inside a LIKE pattern that uses ESCAPE '\'.
func likeEscape(s string) string {
	return strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(s)
}

// PublicPalettes lists public palettes, the most recently changed first, one page at a time.
// It returns up to q.Limit palettes, and whether more follow.
func (s *Store) PublicPalettes(ctx context.Context, q PublicQuery) ([]PublicPalette, bool, error) {
	where := []string{"p.is_public = 1"}
	args := []any{}
	if q.Name != "" {
		where = append(where, `p.name LIKE ? ESCAPE '\'`)
		args = append(args, "%"+likeEscape(q.Name)+"%")
	}
	if q.Line != "" {
		where = append(where, "p.line_id = ?")
		args = append(args, q.Line)
	}
	if q.Kind != "" {
		where = append(where, "p.kind = ?")
		args = append(args, q.Kind)
	}
	if q.After != nil {
		at := fmtTime(q.After.UpdatedAt)
		// The first bound lets the index seek straight to the page.
		where = append(where, "p.updated_at <= ? AND (p.updated_at < ? OR p.id > ?)")
		args = append(args, at, at, q.After.ID)
	}
	args = append(args, q.Limit+1)
	rows, err := s.DB.QueryContext(ctx, `SELECT `+paletteColumns+`, u.display_name
		FROM palettes p JOIN users u ON u.id = p.owner_id
		WHERE `+strings.Join(where, " AND ")+`
		ORDER BY p.updated_at DESC, p.id LIMIT ?`, args...)
	if err != nil {
		return nil, false, err
	}
	var list []PublicPalette
	for rows.Next() {
		var pp PublicPalette
		if pp.Palette, err = scanPalette(rows, &pp.Author); err != nil {
			rows.Close()
			return nil, false, err
		}
		list = append(list, pp)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, false, err
	}
	more := len(list) > q.Limit
	if more {
		list = list[:q.Limit]
	}
	ptrs := make([]*Palette, len(list))
	for i := range list {
		ptrs[i] = &list[i].Palette
	}
	if err := s.tubes(ctx, ptrs...); err != nil {
		return nil, false, err
	}
	return list, more, nil
}

// VisiblePalette returns a palette the account may see: one of its own, or any public one.
// Anything else is ErrNotFound.
func (s *Store) VisiblePalette(ctx context.Context, viewerID, id string) (Palette, error) {
	p, err := scanPalette(s.DB.QueryRowContext(ctx,
		`SELECT `+paletteColumns+` FROM palettes p WHERE p.id = ? AND `+visibleTo,
		id, viewerID))
	if errors.Is(err, sql.ErrNoRows) {
		return p, ErrNotFound
	} else if err != nil {
		return p, err
	}
	err = s.tubes(ctx, &p)
	return p, err
}
