-- Which client email a notification is about: everything from one email shows
-- as one notification. Empty on older ones, which are grouped by their link.
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS email_id TEXT NOT NULL DEFAULT '';
