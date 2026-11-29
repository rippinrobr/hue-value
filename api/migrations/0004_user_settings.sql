-- Each account's study defaults, the same five the app keeps on the device. No row means the
-- app's defaults. line_id and paint_id aren't foreign keys because seeding reloads the catalog;
-- the API checks them against it instead.

CREATE TABLE user_settings (
	user_id    TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
	line_id    TEXT NOT NULL,
	medium     TEXT NOT NULL,
	remember   INTEGER NOT NULL,
	palette    TEXT NOT NULL,
	paint_id   TEXT NOT NULL,
	updated_at TEXT NOT NULL
) STRICT;
