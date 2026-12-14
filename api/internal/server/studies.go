package server

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"slices"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/rippinrobr/hue-value/api/internal/apigen"
	"github.com/rippinrobr/hue-value/api/internal/store"
)

// Limits on a saved study.
const (
	maxStudyName  = 200
	maxStudyTitle = 120
	// The settings and mixes together, as JSON. A study's are a few kilobytes.
	maxStudyData = 64 << 10
	// A save dated this far ahead of the server's clock is refused: the device's clock is wrong,
	// and its save would otherwise win over every later one.
	maxClockAhead = 24 * time.Hour
)

// A study's id is chosen by the device that first saved it, such as a UUID.
var studyID = regexp.MustCompile(`^[A-Za-z0-9-]{8,64}$`)

var errTooManyStudies = fmt.Errorf("You can keep up to %d saved studies. Delete one to make room.", store.MaxStudies)

func studyNotFound() apigen.NotFoundJSONResponse {
	return notFound("You have no saved study with that id.")
}

// cleanText trims a name and checks its length and characters, naming what it is in the error.
func cleanText(s, what string, min, max int) (string, error) {
	s = strings.TrimSpace(s)
	switch n := utf8.RuneCountInString(s); {
	case n < min:
		return s, fmt.Errorf("Give the study a %s.", what)
	case n > max:
		return s, fmt.Errorf("Use a %s of at most %d characters.", what, max)
	case !utf8.ValidString(s) || strings.IndexFunc(s, unicode.IsControl) >= 0:
		return s, fmt.Errorf("The %s has characters that aren't allowed.", what)
	}
	return s, nil
}

// studyFrom checks a study as sent and turns it into what the store keeps.
func (h *handlers) studyFrom(ownerID, id string, in apigen.StudyInput, now time.Time) (store.Study, error) {
	st := store.Study{OwnerID: ownerID, ID: id, Medium: string(in.Medium), Line: in.Line,
		SavedAt: in.SavedAt.UTC(), CreatedAt: now, UpdatedAt: now}
	if !studyID.MatchString(id) {
		return st, errors.New("A study's id is 8 to 64 letters, digits or hyphens.")
	}
	var err error
	if st.Name, err = cleanText(in.Name, "name", 1, maxStudyName); err != nil {
		return st, err
	}
	if in.Title != nil {
		if st.Title, err = cleanText(*in.Title, "title", 0, maxStudyTitle); err != nil {
			return st, err
		}
	}
	if !slices.Contains(paintingMedia, in.Medium) {
		return st, fmt.Errorf("The medium must be oil, water-mixable-oil, acrylic, gouache, watercolor, charcoal or graphite, not %q.", in.Medium)
	}
	if !h.cat.HasLine(in.Line) {
		return st, fmt.Errorf("No product line has the id %q.", in.Line)
	}
	if in.SavedAt.IsZero() || in.SavedAt.After(now.Add(maxClockAhead)) {
		return st, errors.New("savedAt must be when the study was saved, not a time in the future.")
	}
	if in.Settings == nil {
		return st, errors.New("Send the study's settings.")
	}
	if in.Mixes == nil {
		return st, errors.New("Send the study's mixes.")
	}
	settings, err := json.Marshal(in.Settings)
	if err != nil {
		return st, err
	}
	mixes, err := json.Marshal(in.Mixes)
	if err != nil {
		return st, err
	}
	if len(settings)+len(mixes) > maxStudyData {
		return st, fmt.Errorf("A study's settings and mixes can take up to %d KB.", maxStudyData>>10)
	}
	st.Settings, st.Mixes = string(settings), string(mixes)
	return st, nil
}

func apiStudy(st store.Study) (apigen.Study, error) {
	out := apigen.Study{
		Id:        st.ID,
		Name:      st.Name,
		Title:     st.Title,
		Medium:    apigen.PaintingMedium(st.Medium),
		Line:      st.Line,
		SavedAt:   st.SavedAt.UTC(),
		CreatedAt: st.CreatedAt.UTC(),
		UpdatedAt: st.UpdatedAt.UTC(),
	}
	if err := json.Unmarshal([]byte(st.Settings), &out.Settings); err != nil {
		return out, err
	}
	err := json.Unmarshal([]byte(st.Mixes), &out.Mixes)
	return out, err
}

func (h *handlers) ListStudies(ctx context.Context, _ apigen.ListStudiesRequestObject) (apigen.ListStudiesResponseObject, error) {
	u, ok, err := h.acct.signedIn(ctx)
	if err != nil {
		return nil, err
	}
	if !ok {
		return apigen.ListStudies401JSONResponse{UnauthorizedJSONResponse: notSignedIn()}, nil
	}
	list, err := h.acct.db.StudiesOf(ctx, u.ID)
	if err != nil {
		return nil, err
	}
	out := make([]apigen.Study, len(list))
	for i, st := range list {
		if out[i], err = apiStudy(st); err != nil {
			return nil, err
		}
	}
	return apigen.ListStudies200JSONResponse{Studies: out}, nil
}

func (h *handlers) GetStudy(ctx context.Context, req apigen.GetStudyRequestObject) (apigen.GetStudyResponseObject, error) {
	u, ok, err := h.acct.signedIn(ctx)
	if err != nil {
		return nil, err
	}
	if !ok {
		return apigen.GetStudy401JSONResponse{UnauthorizedJSONResponse: notSignedIn()}, nil
	}
	st, err := h.acct.db.StudyOf(ctx, u.ID, req.Id)
	if errors.Is(err, store.ErrNotFound) {
		return apigen.GetStudy404JSONResponse{NotFoundJSONResponse: studyNotFound()}, nil
	} else if err != nil {
		return nil, err
	}
	out, err := apiStudy(st)
	if err != nil {
		return nil, err
	}
	return apigen.GetStudy200JSONResponse(out), nil
}

func (h *handlers) SaveStudy(ctx context.Context, req apigen.SaveStudyRequestObject) (apigen.SaveStudyResponseObject, error) {
	u, ok, err := h.acct.signedIn(ctx)
	if err != nil {
		return nil, err
	}
	if !ok {
		return apigen.SaveStudy401JSONResponse{UnauthorizedJSONResponse: notSignedIn()}, nil
	}
	st, err := h.studyFrom(u.ID, req.Id, *req.Body, h.acct.now().UTC())
	if err != nil {
		return apigen.SaveStudy400JSONResponse{BadRequestJSONResponse: badRequest(err)}, nil
	}
	held, err := h.acct.db.SaveStudy(ctx, st)
	if errors.Is(err, store.ErrTooMany) {
		return apigen.SaveStudy400JSONResponse{BadRequestJSONResponse: badRequest(errTooManyStudies)}, nil
	} else if err != nil {
		return nil, err
	}
	out, err := apiStudy(held)
	if err != nil {
		return nil, err
	}
	return apigen.SaveStudy200JSONResponse(out), nil
}

func (h *handlers) DeleteStudy(ctx context.Context, req apigen.DeleteStudyRequestObject) (apigen.DeleteStudyResponseObject, error) {
	u, ok, err := h.acct.signedIn(ctx)
	if err != nil {
		return nil, err
	}
	if !ok {
		return apigen.DeleteStudy401JSONResponse{UnauthorizedJSONResponse: notSignedIn()}, nil
	}
	if err := h.acct.db.DeleteStudy(ctx, u.ID, req.Id); errors.Is(err, store.ErrNotFound) {
		return apigen.DeleteStudy404JSONResponse{NotFoundJSONResponse: studyNotFound()}, nil
	} else if err != nil {
		return nil, err
	}
	return apigen.DeleteStudy204Response{}, nil
}
