// Package config reads the server's settings from environment variables, so the same build
// runs locally, on staging and in production.
package config

import (
	"fmt"
	"log/slog"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"
)

// Config holds everything the server needs to start.
type Config struct {
	// Addr is where the server listens, such as ":8080".
	Addr string
	// Env names the environment: "local", "staging" or "production".
	Env string
	// Version is the build's version, reported by the health check.
	Version string
	// LogLevel is the lowest level of log line written.
	LogLevel slog.Level
	// ShutdownTimeout is how long open requests get to finish when the server stops.
	ShutdownTimeout time.Duration
	// DatabasePath is the SQLite file.
	DatabasePath string
	// DataDir holds the catalog seed files that `server seed` loads.
	DataDir string
	// BehindFly is true on Fly.io, whose proxy names the caller's address in Fly-Client-IP.
	// Fly.io sets FLY_APP_NAME on its machines.
	BehindFly bool
	// ResendAPIKey sends email through Resend. Without it, emails go to the log.
	ResendAPIKey string
	// MailFrom is the sender of the API's emails.
	MailFrom string
	// AppURL is the web app's address, which emailed links point to.
	AppURL string
	// AllowedOrigins are the web addresses whose pages may call the API (CORS). One "*" in
	// an entry matches part of a host name, for preview addresses.
	AllowedOrigins []string
}

// Load reads the configuration. getenv is os.Getenv outside of tests.
func Load(getenv func(string) string) (Config, error) {
	c := Config{
		Addr:            ":" + or(getenv("PORT"), "8080"),
		Env:             or(getenv("APP_ENV"), "local"),
		Version:         or(getenv("APP_VERSION"), "dev"),
		LogLevel:        slog.LevelInfo,
		ShutdownTimeout: 10 * time.Second,
		DatabasePath:    or(getenv("DATABASE_PATH"), "huevalue.db"),
		DataDir:         or(getenv("DATA_DIR"), "../data"),
		BehindFly:       getenv("FLY_APP_NAME") != "",
		ResendAPIKey:    getenv("RESEND_API_KEY"),
		MailFrom:        or(getenv("MAIL_FROM"), "Hue & Value <hello@mail.huevalue.com>"),
		AppURL:          strings.TrimSuffix(or(getenv("APP_URL"), "http://localhost:5173"), "/"),
	}
	switch c.Env {
	case "local", "staging", "production":
	default:
		return c, fmt.Errorf("APP_ENV must be local, staging or production, not %q", c.Env)
	}
	if v := getenv("LOG_LEVEL"); v != "" {
		if err := c.LogLevel.UnmarshalText([]byte(strings.ToUpper(v))); err != nil {
			return c, fmt.Errorf("LOG_LEVEL: %w", err)
		}
	}
	if v := getenv("SHUTDOWN_TIMEOUT"); v != "" {
		d, err := time.ParseDuration(v)
		if err != nil || d <= 0 {
			return c, fmt.Errorf("SHUTDOWN_TIMEOUT must be a duration such as 10s, not %q", v)
		}
		c.ShutdownTimeout = d
	}
	origins := or(getenv("ALLOWED_ORIGINS"), "http://localhost:5173,http://localhost:4173")
	for _, o := range strings.Split(origins, ",") {
		if o = strings.TrimSuffix(strings.TrimSpace(o), "/"); o == "" {
			continue
		}
		if strings.Count(o, "*") > 1 || !(strings.HasPrefix(o, "https://") || strings.HasPrefix(o, "http://")) {
			return c, fmt.Errorf("ALLOWED_ORIGINS: %q must start with http:// or https:// and have at most one *", o)
		}
		c.AllowedOrigins = append(c.AllowedOrigins, o)
	}
	if u, err := url.Parse(c.AppURL); err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" {
		return c, fmt.Errorf("APP_URL must be an http or https address, not %q", c.AppURL)
	}
	if p := strings.TrimPrefix(c.Addr, ":"); p != "" {
		if n, err := strconv.Atoi(p); err != nil || n < 1 || n > 65535 {
			return c, fmt.Errorf("PORT must be a number from 1 to 65535, not %q", p)
		}
	}
	return c, nil
}

// FromEnv loads the configuration from the process environment.
func FromEnv() (Config, error) { return Load(os.Getenv) }

func or(v, fallback string) string {
	if v == "" {
		return fallback
	}
	return v
}
