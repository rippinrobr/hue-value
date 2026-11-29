package server

import (
	"context"
	"errors"
	"net/url"
	"strings"
	"time"

	"github.com/rippinrobr/hue-value/api/internal/apigen"
	"github.com/rippinrobr/hue-value/api/internal/auth"
	"github.com/rippinrobr/hue-value/api/internal/mail"
	"github.com/rippinrobr/hue-value/api/internal/store"
)

// resetTTL is how long an emailed reset link works.
const resetTTL = time.Hour

// sendTimeout bounds one reset email's sending, retries included.
const sendTimeout = 2 * time.Minute

// resetLink is the web app's reset page. The token rides in the fragment, which browsers
// never send to a server, so it stays out of server logs and Referer headers.
func (a *accounts) resetLink(token string) string {
	return a.appURL + "/reset-password#token=" + url.QueryEscape(token)
}

func (h *handlers) RequestPasswordReset(ctx context.Context, req apigen.RequestPasswordResetRequestObject) (apigen.RequestPasswordResetResponseObject, error) {
	a := h.acct
	if ok, wait := a.perIP.Allow(clientIP(ctx)); !ok {
		return apigen.RequestPasswordReset429JSONResponse{TooManyRequestsJSONResponse: tooMany(wait)}, nil
	}
	email, err := auth.NormalizeEmail(req.Body.Email)
	if err != nil {
		return apigen.RequestPasswordReset400JSONResponse{BadRequestJSONResponse: badRequest(err)}, nil
	}
	accepted := apigen.RequestPasswordReset202Response{}
	// A few emails per address, then one every 20 minutes, so the form can't be used to
	// flood someone's inbox. Going over is answered like any other request.
	if ok, _ := a.resetEmail.Allow(email); !ok {
		a.log.Info("password reset not sent: too many for this address")
		return accepted, nil
	}
	u, err := a.db.UserByEmail(ctx, email)
	if errors.Is(err, store.ErrNotFound) {
		return accepted, nil
	} else if err != nil {
		return nil, err
	}

	now := a.now()
	token := auth.NewToken()
	r := store.PasswordReset{
		ID:        auth.NewID(),
		UserID:    u.ID,
		TokenHash: auth.HashToken(token),
		ExpiresAt: now.Add(resetTTL),
		CreatedAt: now,
	}
	if _, err := a.db.DeleteExpiredPasswordResets(ctx, now); err != nil {
		a.log.Warn("could not delete expired password resets", "error", err)
	}
	if err := a.db.CreatePasswordReset(ctx, r); err != nil {
		return nil, err
	}
	// Sending happens after answering, so an address with an account is answered as fast as
	// one without, and a slow or retried send doesn't hold up the request.
	msg := mail.PasswordReset(u.Email, a.resetLink(token), resetTTL, "password-reset/"+r.ID)
	a.sending.Add(1)
	go func() {
		defer a.sending.Done()
		ctx, cancel := context.WithTimeout(context.Background(), sendTimeout)
		defer cancel()
		id, err := a.mailer.Send(ctx, msg)
		if err != nil {
			a.log.Error("password reset email failed", "user", u.ID, "reset", r.ID, "error", err)
			return
		}
		a.log.Info("password reset email sent", "user", u.ID, "reset", r.ID, "email_id", id)
	}()
	return accepted, nil
}

func (h *handlers) ConfirmPasswordReset(ctx context.Context, req apigen.ConfirmPasswordResetRequestObject) (apigen.ConfirmPasswordResetResponseObject, error) {
	a := h.acct
	if ok, wait := a.perIP.Allow(clientIP(ctx)); !ok {
		return apigen.ConfirmPasswordReset429JSONResponse{TooManyRequestsJSONResponse: tooMany(wait)}, nil
	}
	token := strings.TrimSpace(req.Body.Token)
	if token == "" {
		return invalidResetToken(), nil
	}
	if err := auth.CheckPassword(req.Body.Password); err != nil {
		return apigen.ConfirmPasswordReset400JSONResponse{Code: "bad_request", Message: err.Error()}, nil
	}
	hash, err := a.hasher.Hash(ctx, req.Body.Password)
	if err != nil {
		return nil, err
	}
	userID, err := a.db.ResetPassword(ctx, auth.HashToken(token), hash, a.now())
	if errors.Is(err, store.ErrNotFound) {
		return invalidResetToken(), nil
	} else if err != nil {
		return nil, err
	}
	a.log.Info("password reset", "user", userID)
	return apigen.ConfirmPasswordReset204Response{}, nil
}

func invalidResetToken() apigen.ConfirmPasswordReset400JSONResponse {
	return apigen.ConfirmPasswordReset400JSONResponse{Code: "invalid_reset_token",
		Message: "This reset link has expired or was already used. Ask for a new one."}
}
