-- Accounts: users and their signed-in sessions.
-- Tokens are never stored, only their SHA-256 hashes, so a copy of the database can't sign anyone in.

CREATE TABLE users (
	id            TEXT PRIMARY KEY,
	email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
	password_hash TEXT NOT NULL,
	display_name  TEXT NOT NULL DEFAULT '',
	created_at    TEXT NOT NULL
) STRICT;

-- One row per signed-in device. Refreshing replaces both token hashes; signing out deletes the row.
CREATE TABLE sessions (
	id                 TEXT PRIMARY KEY,
	user_id            TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
	access_hash        TEXT NOT NULL UNIQUE,
	access_expires_at  TEXT NOT NULL,
	refresh_hash       TEXT NOT NULL UNIQUE,
	refresh_expires_at TEXT NOT NULL,
	created_at         TEXT NOT NULL
) STRICT;

CREATE INDEX sessions_user ON sessions (user_id);
CREATE INDEX sessions_refresh_expiry ON sessions (refresh_expires_at);
