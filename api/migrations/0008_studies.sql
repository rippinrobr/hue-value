-- Saved studies: each one's record only. The photo, and the value map drawn from it, stay on the
-- device that saved the study. The id is chosen by that device, so it is unique per owner, not
-- across the table. settings and mixes are the app's own JSON, kept as sent. saved_at is when the
-- device saved it; the newest save of a study wins.

CREATE TABLE studies (
	owner_id   TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
	id         TEXT NOT NULL,
	name       TEXT NOT NULL,
	title      TEXT NOT NULL,
	medium     TEXT NOT NULL,
	line_id    TEXT NOT NULL,
	settings   TEXT NOT NULL,
	mixes      TEXT NOT NULL,
	saved_at   TEXT NOT NULL,
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL,
	PRIMARY KEY (owner_id, id)
) STRICT;

CREATE INDEX studies_saved ON studies (owner_id, saved_at);
