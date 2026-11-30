package server

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/rippinrobr/hue-value/api/internal/apigen"
	"github.com/rippinrobr/hue-value/api/internal/auth"
	"github.com/rippinrobr/hue-value/api/internal/catalog"
	"github.com/rippinrobr/hue-value/api/internal/store"
)

// Limits on a palette.
const (
	maxPaletteName = 60
	minLimited     = 2
	maxLimited     = 6
)

// item finds a tube in the catalog, by line and id.
func (h *handlers) item(line, id string) (catalog.Item, bool) {
	for _, it := range h.cat.LineItems(line) {
		if it.ID == id {
			return it, true
		}
	}
	return catalog.Item{}, false
}

func (h *handlers) apiPalette(p store.Palette) apigen.Palette {
	tubes := make([]apigen.PaletteTube, len(p.Tubes))
	for i, t := range p.Tubes {
		it, _ := h.item(p.Line, t.Item)
		tubes[i] = apigen.PaletteTube{Item: t.Item, Role: apigen.PaletteRole(t.Role), Name: it.Name, Code: it.Code}
	}
	return apigen.Palette{
		Id:        p.ID,
		Name:      p.Name,
		Line:      p.Line,
		Kind:      apigen.PaletteKind(p.Kind),
		Tubes:     tubes,
		IsPublic:  p.IsPublic,
		CreatedAt: p.CreatedAt.UTC(),
		UpdatedAt: p.UpdatedAt.UTC(),
	}
}

// checkPalette applies a palette's rules, tidying the name, and returns what's wrong in words
// fit to show the person.
func (h *handlers) checkPalette(p *store.Palette) error {
	p.Name = strings.TrimSpace(p.Name)
	switch n := utf8.RuneCountInString(p.Name); {
	case n == 0:
		return errors.New("Give the palette a name.")
	case n > maxPaletteName:
		return errors.New("Use a name of at most 60 characters.")
	case !utf8.ValidString(p.Name) || strings.IndexFunc(p.Name, unicode.IsControl) >= 0:
		return errors.New("The name has characters that aren't allowed.")
	}
	if !h.cat.HasLine(p.Line) {
		return fmt.Errorf("No product line has the id %q.", p.Line)
	}
	seen := map[string]bool{}
	roles := map[string]int{}
	for _, t := range p.Tubes {
		if _, ok := h.item(p.Line, t.Item); !ok {
			return fmt.Errorf("The %s line has no paint with the id %q.", p.Line, t.Item)
		}
		if seen[t.Item] {
			return fmt.Errorf("%q is in the palette twice.", t.Item)
		}
		seen[t.Item] = true
		switch apigen.PaletteRole(t.Role) {
		case apigen.Main, apigen.Darkener, apigen.Partner:
		default:
			return fmt.Errorf("A tube's role must be main, darkener or partner, not %q.", t.Role)
		}
		roles[t.Role]++
	}
	switch apigen.PaletteKind(p.Kind) {
	case apigen.Monochrome:
		if roles["main"] != 1 {
			return errors.New("A one-color palette has exactly one main tube.")
		}
		if roles["darkener"] > 1 || roles["partner"] > 1 {
			return errors.New("A one-color palette has at most one darkener and one partner.")
		}
	case apigen.Limited:
		if roles["darkener"] > 0 || roles["partner"] > 0 {
			return errors.New("In a limited palette every tube is a main tube.")
		}
		if n := len(p.Tubes); n < minLimited || n > maxLimited {
			return errors.New("A limited palette has 2 to 6 tubes, plus white.")
		}
	default:
		return fmt.Errorf("The kind must be monochrome or limited, not %q.", p.Kind)
	}
	return nil
}

func tubesFrom(in []apigen.PaletteTubeInput) []store.PaletteTube {
	out := make([]store.PaletteTube, len(in))
	for i, t := range in {
		out[i] = store.PaletteTube{Item: strings.TrimSpace(t.Item), Role: string(t.Role)}
	}
	return out
}

func paletteNotFound() apigen.NotFoundJSONResponse {
	return notFound("You have no palette with that id.")
}

func (h *handlers) ListPalettes(ctx context.Context, _ apigen.ListPalettesRequestObject) (apigen.ListPalettesResponseObject, error) {
	u, ok, err := h.acct.signedIn(ctx)
	if err != nil {
		return nil, err
	}
	if !ok {
		return apigen.ListPalettes401JSONResponse{UnauthorizedJSONResponse: notSignedIn()}, nil
	}
	list, err := h.acct.db.PalettesOf(ctx, u.ID)
	if err != nil {
		return nil, err
	}
	out := make([]apigen.Palette, len(list))
	for i, p := range list {
		out[i] = h.apiPalette(p)
	}
	return apigen.ListPalettes200JSONResponse{Palettes: out}, nil
}

func (h *handlers) CreatePalette(ctx context.Context, req apigen.CreatePaletteRequestObject) (apigen.CreatePaletteResponseObject, error) {
	u, ok, err := h.acct.signedIn(ctx)
	if err != nil {
		return nil, err
	}
	if !ok {
		return apigen.CreatePalette401JSONResponse{UnauthorizedJSONResponse: notSignedIn()}, nil
	}
	now := h.acct.now().UTC()
	p := store.Palette{
		ID:        auth.NewID(),
		OwnerID:   u.ID,
		Name:      req.Body.Name,
		Line:      req.Body.Line,
		Kind:      string(req.Body.Kind),
		Tubes:     tubesFrom(req.Body.Tubes),
		CreatedAt: now,
		UpdatedAt: now,
	}
	if err := h.checkPalette(&p); err != nil {
		return apigen.CreatePalette400JSONResponse{BadRequestJSONResponse: badRequest(err)}, nil
	}
	if err := h.acct.db.CreatePalette(ctx, p); errors.Is(err, store.ErrTooMany) {
		return apigen.CreatePalette400JSONResponse{BadRequestJSONResponse: badRequest(
			fmt.Errorf("You can keep up to %d palettes. Delete one to make room.", store.MaxPalettes))}, nil
	} else if err != nil {
		return nil, err
	}
	return apigen.CreatePalette201JSONResponse(h.apiPalette(p)), nil
}

func (h *handlers) GetPalette(ctx context.Context, req apigen.GetPaletteRequestObject) (apigen.GetPaletteResponseObject, error) {
	u, ok, err := h.acct.signedIn(ctx)
	if err != nil {
		return nil, err
	}
	if !ok {
		return apigen.GetPalette401JSONResponse{UnauthorizedJSONResponse: notSignedIn()}, nil
	}
	p, err := h.acct.db.PaletteOf(ctx, u.ID, req.Id)
	if errors.Is(err, store.ErrNotFound) {
		return apigen.GetPalette404JSONResponse{NotFoundJSONResponse: paletteNotFound()}, nil
	} else if err != nil {
		return nil, err
	}
	return apigen.GetPalette200JSONResponse(h.apiPalette(p)), nil
}

func (h *handlers) UpdatePalette(ctx context.Context, req apigen.UpdatePaletteRequestObject) (apigen.UpdatePaletteResponseObject, error) {
	u, ok, err := h.acct.signedIn(ctx)
	if err != nil {
		return nil, err
	}
	if !ok {
		return apigen.UpdatePalette401JSONResponse{UnauthorizedJSONResponse: notSignedIn()}, nil
	}
	p, err := h.acct.db.PaletteOf(ctx, u.ID, req.Id)
	if errors.Is(err, store.ErrNotFound) {
		return apigen.UpdatePalette404JSONResponse{NotFoundJSONResponse: paletteNotFound()}, nil
	} else if err != nil {
		return nil, err
	}
	b := req.Body
	if b.Name != nil {
		p.Name = *b.Name
	}
	if b.Line != nil {
		p.Line = *b.Line
	}
	if b.Kind != nil {
		p.Kind = string(*b.Kind)
	}
	if b.Tubes != nil {
		p.Tubes = tubesFrom(*b.Tubes)
	}
	if err := h.checkPalette(&p); err != nil {
		return apigen.UpdatePalette400JSONResponse{BadRequestJSONResponse: badRequest(err)}, nil
	}
	p.UpdatedAt = h.acct.now().UTC()
	if err := h.acct.db.UpdatePalette(ctx, p); errors.Is(err, store.ErrNotFound) {
		return apigen.UpdatePalette404JSONResponse{NotFoundJSONResponse: paletteNotFound()}, nil
	} else if err != nil {
		return nil, err
	}
	return apigen.UpdatePalette200JSONResponse(h.apiPalette(p)), nil
}

func (h *handlers) DeletePalette(ctx context.Context, req apigen.DeletePaletteRequestObject) (apigen.DeletePaletteResponseObject, error) {
	u, ok, err := h.acct.signedIn(ctx)
	if err != nil {
		return nil, err
	}
	if !ok {
		return apigen.DeletePalette401JSONResponse{UnauthorizedJSONResponse: notSignedIn()}, nil
	}
	if err := h.acct.db.DeletePalette(ctx, u.ID, req.Id); errors.Is(err, store.ErrNotFound) {
		return apigen.DeletePalette404JSONResponse{NotFoundJSONResponse: paletteNotFound()}, nil
	} else if err != nil {
		return nil, err
	}
	return apigen.DeletePalette204Response{}, nil
}
