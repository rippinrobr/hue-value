package config

import (
	"log/slog"
	"testing"
	"time"
)

func env(values map[string]string) func(string) string {
	return func(k string) string { return values[k] }
}

func TestDefaults(t *testing.T) {
	c, err := Load(env(nil))
	if err != nil {
		t.Fatal(err)
	}
	if c.Addr != ":8080" || c.Env != "local" || c.Version != "dev" ||
		c.LogLevel != slog.LevelInfo || c.ShutdownTimeout != 10*time.Second ||
		c.DatabasePath != "huevalue.db" || c.DataDir != "../data" ||
		c.ResendAPIKey != "" || c.MailFrom != "Hue & Value <hello@mail.huevalue.com>" ||
		c.AppURL != "http://localhost:5173" || c.BehindFly ||
		len(c.AllowedOrigins) != 2 || c.AllowedOrigins[0] != "http://localhost:5173" {
		t.Errorf("defaults %+v", c)
	}
}

func TestFromEnvironment(t *testing.T) {
	c, err := Load(env(map[string]string{
		"PORT": "9000", "APP_ENV": "staging", "APP_VERSION": "v1.2.0",
		"LOG_LEVEL": "debug", "SHUTDOWN_TIMEOUT": "3s",
		"DATABASE_PATH": "/data/huevalue.db", "DATA_DIR": "/app/data",
		"FLY_APP_NAME": "hue-value-api-staging", "RESEND_API_KEY": "re_x",
		"MAIL_FROM": "Test <t@example.com>", "APP_URL": "https://huevalue.com/",
		"ALLOWED_ORIGINS": " https://huevalue.com/, https://*-hue-value.rippinrobr.workers.dev ,",
	}))
	if err != nil {
		t.Fatal(err)
	}
	if c.Addr != ":9000" || c.Env != "staging" || c.Version != "v1.2.0" ||
		c.LogLevel != slog.LevelDebug || c.ShutdownTimeout != 3*time.Second ||
		c.DatabasePath != "/data/huevalue.db" || c.DataDir != "/app/data" ||
		!c.BehindFly || c.ResendAPIKey != "re_x" || c.MailFrom != "Test <t@example.com>" ||
		c.AppURL != "https://huevalue.com" || len(c.AllowedOrigins) != 2 ||
		c.AllowedOrigins[0] != "https://huevalue.com" || c.AllowedOrigins[1] != "https://*-hue-value.rippinrobr.workers.dev" {
		t.Errorf("config %+v", c)
	}
}

func TestRejectsBadValues(t *testing.T) {
	for _, bad := range []map[string]string{
		{"APP_ENV": "prod"},
		{"PORT": "eighty"},
		{"PORT": "70000"},
		{"LOG_LEVEL": "loud"},
		{"SHUTDOWN_TIMEOUT": "soon"},
		{"SHUTDOWN_TIMEOUT": "-1s"},
		{"APP_URL": "huevalue.com"},
		{"APP_URL": "ftp://huevalue.com"},
		{"ALLOWED_ORIGINS": "huevalue.com"},
		{"ALLOWED_ORIGINS": "https://*.*.example.com"},
	} {
		if _, err := Load(env(bad)); err == nil {
			t.Errorf("%v: no error", bad)
		}
	}
}
