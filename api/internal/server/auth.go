package server

import (
	"context"
	"errors"
	"log/slog"
	"math"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/rippinrobr/hue-value/api/internal/apigen"
	"github.com/rippinrobr/hue-value/api/internal/auth"
	"github.com/rippinrobr/hue-value/api/internal/config"
	"github.com/rippinrobr/hue-value/api/internal/mail"
	"github.com/rippinrobr/hue-value/api/internal/store"
)

// Token lifetimes. Refreshing renews both, so a device used at least once a month stays signed in.
const (
	accessTTL  = 15 * time.Minute
	refreshTTL = 30 * 24 * time.Hour
)

// accounts holds what the sign-in handlers share.
type accounts struct {
	db     *store.Store
	hasher *auth.Hasher
	log    *slog.Logger
	now    func() time.Time

	// perIP caps sign-up, sign-in, refresh and reset calls from one address; signupIP caps
	// new accounts from one address; perEmail caps wrong passwords against one account;
	// resetEmail caps reset emails to one address.
	perIP      *auth.Limiter
	signupIP   *auth.Limiter
	perEmail   *auth.Limiter
	resetEmail *auth.Limiter

	mailer  mail.Sender
	appURL  string
	sending sync.WaitGroup // emails still being sent, which tests wait for
}

func newAccounts(cfg config.Config, db *store.Store, log *slog.Logger, mailer mail.Sender) *accounts {
	return &accounts{
		db:         db,
		hasher:     auth.NewHasher(auth.DefaultParams, 2),
		log:        log,
		now:        time.Now,
		perIP:      auth.NewLimiter(20, 6*time.Second),
		signupIP:   auth.NewLimiter(5, 10*time.Minute),
		perEmail:   auth.NewLimiter(5, time.Minute),
		resetEmail: auth.NewLimiter(3, 20*time.Minute),
		mailer:     mailer,
		appURL:     cfg.AppURL,
	}
}

type ctxKey int

const (
	clientIPKey ctxKey = iota
	bearerKey
)

// requestInfo puts the caller's address and bearer token into the request's context, where
// the generated handlers can't otherwise see them. Behind Fly.io's proxy the address comes
// from the Fly-Client-IP header, which the proxy sets and callers can't forge.
func requestInfo(behindFly bool, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ip := r.Header.Get("Fly-Client-IP")
		if !behindFly || ip == "" {
			ip, _, _ = net.SplitHostPort(r.RemoteAddr)
		}
		ctx := context.WithValue(r.Context(), clientIPKey, ip)
		if scheme, token, ok := strings.Cut(r.Header.Get("Authorization"), " "); ok && strings.EqualFold(scheme, "Bearer") {
			ctx = context.WithValue(ctx, bearerKey, strings.TrimSpace(token))
		}
		if strings.HasPrefix(r.URL.Path, "/v1/auth/") {
			w.Header().Set("Cache-Control", "no-store")
		}
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func clientIP(ctx context.Context) string { s, _ := ctx.Value(clientIPKey).(string); return s }
func bearer(ctx context.Context) string   { s, _ := ctx.Value(bearerKey).(string); return s }

func tooMany(wait time.Duration) apigen.TooManyRequestsJSONResponse {
	return apigen.TooManyRequestsJSONResponse{
		Body:    apigen.Error{Code: "too_many_requests", Message: "Too many tries. Wait a little and try again."},
		Headers: apigen.TooManyRequestsResponseHeaders{RetryAfter: int(math.Ceil(wait.Seconds()))},
	}
}

func badRequest(err error) apigen.BadRequestJSONResponse {
	return apigen.BadRequestJSONResponse{Code: "bad_request", Message: err.Error()}
}

func unauthorized(code, message string) apigen.UnauthorizedJSONResponse {
	return apigen.UnauthorizedJSONResponse{Code: code, Message: message}
}

func apiUser(u store.User) apigen.User {
	return apigen.User{Id: u.ID, Email: u.Email, DisplayName: u.DisplayName, CreatedAt: u.CreatedAt}
}

// issue starts a new session for u and returns its tokens.
func (a *accounts) issue(ctx context.Context, u store.User) (apigen.Session, error) {
	now := a.now()
	access, refresh := auth.NewToken(), auth.NewToken()
	ss := store.Session{
		ID:               auth.NewID(),
		UserID:           u.ID,
		AccessHash:       auth.HashToken(access),
		AccessExpiresAt:  now.Add(accessTTL),
		RefreshHash:      auth.HashToken(refresh),
		RefreshExpiresAt: now.Add(refreshTTL),
		CreatedAt:        now,
	}
	if err := a.db.CreateSession(ctx, ss); err != nil {
		return apigen.Session{}, err
	}
	if n, err := a.db.DeleteExpiredSessions(ctx, now); err != nil {
		a.log.Warn("could not delete expired sessions", "error", err)
	} else if n > 0 {
		a.log.Info("deleted expired sessions", "count", n)
	}
	return session(access, refresh, ss, u), nil
}

func session(access, refresh string, ss store.Session, u store.User) apigen.Session {
	return apigen.Session{
		TokenType:        apigen.Bearer,
		AccessToken:      access,
		AccessExpiresAt:  ss.AccessExpiresAt.UTC(),
		RefreshToken:     refresh,
		RefreshExpiresAt: ss.RefreshExpiresAt.UTC(),
		User:             apiUser(u),
	}
}

func (h *handlers) SignUp(ctx context.Context, req apigen.SignUpRequestObject) (apigen.SignUpResponseObject, error) {
	a := h.acct
	if ok, wait := a.perIP.Allow(clientIP(ctx)); !ok {
		return apigen.SignUp429JSONResponse{TooManyRequestsJSONResponse: tooMany(wait)}, nil
	}
	email, err := auth.NormalizeEmail(req.Body.Email)
	if err == nil {
		err = auth.CheckPassword(req.Body.Password)
	}
	name := ""
	if err == nil && req.Body.DisplayName != nil {
		name, err = auth.CleanDisplayName(*req.Body.DisplayName)
	}
	if err != nil {
		return apigen.SignUp400JSONResponse{BadRequestJSONResponse: badRequest(err)}, nil
	}
	if ok, wait := a.signupIP.Allow(clientIP(ctx)); !ok {
		return apigen.SignUp429JSONResponse{TooManyRequestsJSONResponse: tooMany(wait)}, nil
	}
	hash, err := a.hasher.Hash(ctx, req.Body.Password)
	if err != nil {
		return nil, err
	}
	u := store.User{ID: auth.NewID(), Email: email, PasswordHash: hash, DisplayName: name, CreatedAt: a.now().UTC()}
	if err := a.db.CreateUser(ctx, u); errors.Is(err, store.ErrEmailTaken) {
		return apigen.SignUp409JSONResponse{Code: "email_taken",
			Message: "An account already uses that email address. Sign in instead."}, nil
	} else if err != nil {
		return nil, err
	}
	s, err := a.issue(ctx, u)
	if err != nil {
		return nil, err
	}
	a.log.Info("signed up", "user", u.ID)
	return apigen.SignUp201JSONResponse(s), nil
}

func (h *handlers) LogIn(ctx context.Context, req apigen.LogInRequestObject) (apigen.LogInResponseObject, error) {
	a := h.acct
	if ok, wait := a.perIP.Allow(clientIP(ctx)); !ok {
		return apigen.LogIn429JSONResponse{TooManyRequestsJSONResponse: tooMany(wait)}, nil
	}
	email, err := auth.NormalizeEmail(req.Body.Email)
	if err != nil {
		return apigen.LogIn400JSONResponse{BadRequestJSONResponse: badRequest(err)}, nil
	}
	if req.Body.Password == "" {
		return apigen.LogIn400JSONResponse{BadRequestJSONResponse: badRequest(errors.New("Enter your password."))}, nil
	}
	if ok, wait := a.perEmail.Allow(email); !ok {
		return apigen.LogIn429JSONResponse{TooManyRequestsJSONResponse: tooMany(wait)}, nil
	}
	u, err := a.db.UserByEmail(ctx, email)
	if err != nil && !errors.Is(err, store.ErrNotFound) {
		return nil, err
	}
	// An unknown email still runs a full hash check, so the answer's timing doesn't say
	// whether the account exists.
	ok, err := a.hasher.Check(ctx, req.Body.Password, u.PasswordHash)
	if err != nil {
		return nil, err
	}
	if !ok {
		return apigen.LogIn401JSONResponse{UnauthorizedJSONResponse: unauthorized("wrong_credentials",
			"That email address and password don't match an account.")}, nil
	}
	a.perEmail.Reset(email)
	s, err := a.issue(ctx, u)
	if err != nil {
		return nil, err
	}
	a.log.Info("signed in", "user", u.ID)
	return apigen.LogIn200JSONResponse(s), nil
}

func (h *handlers) RefreshSession(ctx context.Context, req apigen.RefreshSessionRequestObject) (apigen.RefreshSessionResponseObject, error) {
	a := h.acct
	if ok, wait := a.perIP.Allow(clientIP(ctx)); !ok {
		return apigen.RefreshSession429JSONResponse{TooManyRequestsJSONResponse: tooMany(wait)}, nil
	}
	old := strings.TrimSpace(req.Body.RefreshToken)
	if old == "" {
		return apigen.RefreshSession400JSONResponse{BadRequestJSONResponse: badRequest(errors.New("Send the refresh token."))}, nil
	}
	now := a.now()
	access, refresh := auth.NewToken(), auth.NewToken()
	next := store.Session{
		AccessHash:       auth.HashToken(access),
		AccessExpiresAt:  now.Add(accessTTL),
		RefreshHash:      auth.HashToken(refresh),
		RefreshExpiresAt: now.Add(refreshTTL),
	}
	_, userID, err := a.db.RotateSession(ctx, auth.HashToken(old), now, next)
	if errors.Is(err, store.ErrNotFound) {
		return apigen.RefreshSession401JSONResponse{UnauthorizedJSONResponse: unauthorized("session_ended",
			"This sign-in has ended. Sign in again.")}, nil
	} else if err != nil {
		return nil, err
	}
	u, err := a.db.UserByID(ctx, userID)
	if err != nil {
		return nil, err
	}
	return apigen.RefreshSession200JSONResponse(session(access, refresh, next, u)), nil
}

func (h *handlers) LogOut(ctx context.Context, _ apigen.LogOutRequestObject) (apigen.LogOutResponseObject, error) {
	a := h.acct
	token := bearer(ctx)
	if token == "" {
		return apigen.LogOut401JSONResponse{UnauthorizedJSONResponse: unauthorized("unauthorized",
			"Sign in first.")}, nil
	}
	id, userID, err := a.db.SessionByAccess(ctx, auth.HashToken(token), a.now())
	if errors.Is(err, store.ErrNotFound) {
		return apigen.LogOut401JSONResponse{UnauthorizedJSONResponse: unauthorized("unauthorized",
			"That access token isn't valid. It may have expired.")}, nil
	} else if err != nil {
		return nil, err
	}
	if err := a.db.DeleteSession(ctx, id); err != nil {
		return nil, err
	}
	a.log.Info("signed out", "user", userID)
	return apigen.LogOut204Response{}, nil
}
