package server

import (
	"context"
	"errors"
	"fmt"
	"slices"

	"github.com/rippinrobr/hue-value/api/internal/apigen"
	"github.com/rippinrobr/hue-value/api/internal/auth"
	"github.com/rippinrobr/hue-value/api/internal/catalog"
	"github.com/rippinrobr/hue-value/api/internal/store"
)

// defaultSettings are the app's own defaults, for an account that never saved any.
func defaultSettings(u store.User) store.Settings {
	return store.Settings{UserID: u.ID, Line: "artisan", Medium: "water-mixable-oil", Palette: "mono", UpdatedAt: u.CreatedAt}
}

// signedIn returns the account the request's access token belongs to, or false when there's
// no valid token, which the caller answers with 401.
func (a *accounts) signedIn(ctx context.Context) (store.User, bool, error) {
	token := bearer(ctx)
	if token == "" {
		return store.User{}, false, nil
	}
	_, userID, err := a.db.SessionByAccess(ctx, auth.HashToken(token), a.now())
	if errors.Is(err, store.ErrNotFound) {
		return store.User{}, false, nil
	} else if err != nil {
		return store.User{}, false, err
	}
	u, err := a.db.UserByID(ctx, userID)
	if errors.Is(err, store.ErrNotFound) {
		return store.User{}, false, nil
	}
	return u, err == nil, err
}

func notSignedIn() apigen.UnauthorizedJSONResponse {
	return unauthorized("unauthorized", "Sign in first. If you are, the access token may have expired: refresh it.")
}

func (h *handlers) GetMe(ctx context.Context, _ apigen.GetMeRequestObject) (apigen.GetMeResponseObject, error) {
	u, ok, err := h.acct.signedIn(ctx)
	if err != nil {
		return nil, err
	}
	if !ok {
		return apigen.GetMe401JSONResponse{UnauthorizedJSONResponse: notSignedIn()}, nil
	}
	return apigen.GetMe200JSONResponse(apiUser(u)), nil
}

func (h *handlers) UpdateMe(ctx context.Context, req apigen.UpdateMeRequestObject) (apigen.UpdateMeResponseObject, error) {
	u, ok, err := h.acct.signedIn(ctx)
	if err != nil {
		return nil, err
	}
	if !ok {
		return apigen.UpdateMe401JSONResponse{UnauthorizedJSONResponse: notSignedIn()}, nil
	}
	if req.Body.DisplayName != nil {
		name, err := auth.CleanDisplayName(*req.Body.DisplayName)
		if err != nil {
			return apigen.UpdateMe400JSONResponse{BadRequestJSONResponse: badRequest(err)}, nil
		}
		if err := h.acct.db.SetDisplayName(ctx, u.ID, name); err != nil {
			return nil, err
		}
		u.DisplayName = name
	}
	return apigen.UpdateMe200JSONResponse(apiUser(u)), nil
}

func (h *handlers) settingsFor(ctx context.Context, u store.User) (store.Settings, error) {
	st, err := h.acct.db.SettingsFor(ctx, u.ID)
	if errors.Is(err, store.ErrNotFound) {
		return defaultSettings(u), nil
	}
	return st, err
}

func apiSettings(st store.Settings) apigen.Settings {
	return apigen.Settings{
		Line:        st.Line,
		Medium:      apigen.PaintingMedium(st.Medium),
		Remember:    st.Remember,
		Palette:     apigen.PaletteId(st.Palette),
		Paint:       st.Paint,
		HiddenLines: append([]string{}, st.HiddenLines...),
		UpdatedAt:   st.UpdatedAt.UTC(),
	}
}

// hiddenLines checks the lines a painter chose to hide and puts them in catalog order, once each.
// Every medium the catalog has lines in keeps at least one shown, so a study can always be made.
func (h *handlers) hiddenLines(ids []string) ([]string, error) {
	hide := map[string]bool{}
	for _, id := range ids {
		if !h.cat.HasLine(id) {
			return nil, fmt.Errorf("No product line has the id %q.", id)
		}
		hide[id] = true
	}
	out := []string{}
	shown := map[string]bool{}
	media := []string{}
	for _, l := range h.cat.Lines {
		if !slices.Contains(media, l.Medium) {
			media = append(media, l.Medium)
		}
		if hide[l.ID] {
			out = append(out, l.ID)
		} else {
			shown[l.Medium] = true
		}
	}
	for _, m := range media {
		if !shown[m] {
			return nil, fmt.Errorf("Keep at least one %s line shown.", m)
		}
	}
	return out, nil
}

func (h *handlers) GetSettings(ctx context.Context, _ apigen.GetSettingsRequestObject) (apigen.GetSettingsResponseObject, error) {
	u, ok, err := h.acct.signedIn(ctx)
	if err != nil {
		return nil, err
	}
	if !ok {
		return apigen.GetSettings401JSONResponse{UnauthorizedJSONResponse: notSignedIn()}, nil
	}
	st, err := h.settingsFor(ctx, u)
	if err != nil {
		return nil, err
	}
	return apigen.GetSettings200JSONResponse(apiSettings(st)), nil
}

var (
	paintingMedia = []apigen.PaintingMedium{
		apigen.Oil, apigen.WaterMixableOil, apigen.Acrylic, apigen.Gouache, apigen.Watercolor,
		apigen.Charcoal, apigen.Graphite,
	}
	paletteIDs = []apigen.PaletteId{apigen.Mono, apigen.Zorn, apigen.Primary, apigen.Warmcool}
)

func (h *handlers) UpdateSettings(ctx context.Context, req apigen.UpdateSettingsRequestObject) (apigen.UpdateSettingsResponseObject, error) {
	u, ok, err := h.acct.signedIn(ctx)
	if err != nil {
		return nil, err
	}
	if !ok {
		return apigen.UpdateSettings401JSONResponse{UnauthorizedJSONResponse: notSignedIn()}, nil
	}
	st, err := h.settingsFor(ctx, u)
	if err != nil {
		return nil, err
	}
	bad := func(format string, args ...any) apigen.UpdateSettings400JSONResponse {
		return apigen.UpdateSettings400JSONResponse{BadRequestJSONResponse: badRequest(fmt.Errorf(format, args...))}
	}
	b := req.Body
	if b.Line != nil {
		if !h.cat.HasLine(*b.Line) {
			return bad("No product line has the id %q.", *b.Line), nil
		}
		st.Line = *b.Line
	}
	if b.Medium != nil {
		if !slices.Contains(paintingMedia, *b.Medium) {
			return bad("The medium must be oil, water-mixable-oil, acrylic, gouache, watercolor, charcoal or graphite, not %q.", *b.Medium), nil
		}
		st.Medium = string(*b.Medium)
	}
	if b.Palette != nil {
		if !slices.Contains(paletteIDs, *b.Palette) {
			return bad("The palette must be mono, zorn, primary or warmcool, not %q.", *b.Palette), nil
		}
		st.Palette = string(*b.Palette)
	}
	if b.Remember != nil {
		st.Remember = *b.Remember
	}
	if b.HiddenLines != nil {
		hidden, err := h.hiddenLines(*b.HiddenLines)
		if err != nil {
			return apigen.UpdateSettings400JSONResponse{BadRequestJSONResponse: badRequest(err)}, nil
		}
		st.HiddenLines = hidden
	}
	inLine := func(paint string) bool {
		return slices.ContainsFunc(h.cat.LineItems(st.Line), func(it catalog.Item) bool { return it.ID == paint })
	}
	switch {
	case b.Paint != nil && *b.Paint != "" && !inLine(*b.Paint):
		return bad("The %s line has no paint with the id %q.", st.Line, *b.Paint), nil
	case b.Paint != nil:
		st.Paint = *b.Paint
	case st.Paint != "" && !inLine(st.Paint):
		st.Paint = "" // a new line without a paint: the old paint isn't in it
	}
	st.UpdatedAt = h.acct.now().UTC()
	if err := h.acct.db.SaveSettings(ctx, st); err != nil {
		return nil, err
	}
	return apigen.UpdateSettings200JSONResponse(apiSettings(st)), nil
}
