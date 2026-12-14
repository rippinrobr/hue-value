-- The product lines a painter chose not to see, as a JSON array of line ids. Hiding rather than
-- showing means lines added to the catalog later appear for everyone without a change here.
ALTER TABLE user_settings ADD COLUMN hidden_lines TEXT NOT NULL DEFAULT '[]';
