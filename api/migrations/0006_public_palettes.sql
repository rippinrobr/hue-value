-- Public palettes: the list everyone can browse, newest change first, pages by (updated_at, id).
CREATE INDEX palettes_public ON palettes (updated_at DESC, id) WHERE is_public = 1;

-- Copies point at their original. Deleting a palette clears those links, so find them by index.
CREATE INDEX palettes_copied_from ON palettes (copied_from_id) WHERE copied_from_id IS NOT NULL;
