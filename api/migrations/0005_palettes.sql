-- Saved palettes. A palette is built from tubes of one product line, each with a role; white is
-- always the line's own and isn't stored. line_id and item_id aren't foreign keys because seeding
-- reloads the catalog; the API checks them against it instead.
--
-- kind: monochrome (one main tube, an optional darkener and an optional partner) or limited
-- (2 to 6 main tubes). is_public and copied_from_id are for public palettes (M6).

CREATE TABLE palettes (
	id             TEXT PRIMARY KEY,
	owner_id       TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
	name           TEXT NOT NULL,
	line_id        TEXT NOT NULL,
	kind           TEXT NOT NULL CHECK (kind IN ('monochrome', 'limited')),
	is_public      INTEGER NOT NULL DEFAULT 0,
	copied_from_id TEXT REFERENCES palettes (id) ON DELETE SET NULL,
	created_at     TEXT NOT NULL,
	updated_at     TEXT NOT NULL
) STRICT;

CREATE INDEX palettes_owner ON palettes (owner_id, updated_at);

CREATE TABLE palette_items (
	palette_id TEXT NOT NULL REFERENCES palettes (id) ON DELETE CASCADE,
	item_id    TEXT NOT NULL,
	role       TEXT NOT NULL CHECK (role IN ('main', 'darkener', 'partner')),
	sort       INTEGER NOT NULL,
	PRIMARY KEY (palette_id, sort),
	UNIQUE (palette_id, item_id)
) STRICT;
