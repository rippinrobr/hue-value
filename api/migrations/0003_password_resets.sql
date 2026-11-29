-- Password reset links. Like session tokens, only the token's SHA-256 hash is kept. A row is
-- deleted when its link is used, so each link works once; asking again replaces the earlier row.

CREATE TABLE password_resets (
	id         TEXT PRIMARY KEY,
	user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
	token_hash TEXT NOT NULL UNIQUE,
	expires_at TEXT NOT NULL,
	created_at TEXT NOT NULL
) STRICT;

CREATE INDEX password_resets_user ON password_resets (user_id);
CREATE INDEX password_resets_expiry ON password_resets (expires_at);
