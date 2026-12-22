-- Notifications shared by every device.
-- notifications: what the AI agent tells or asks the owner (project_id is
-- empty for a new email that isn't a job yet). notif_state: what the owner did
-- with any notification, including the ones the Dashboard works out by itself
-- (payments, signatures, reminders...), by key.
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,                 -- 'question' | 'todo' | 'news'
  client TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  options JSONB NOT NULL DEFAULT '[]'::jsonb,
  link TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  answer TEXT,
  answered_at TIMESTAMPTZ,
  agent_seen_at TIMESTAMPTZ,          -- the agent has read the answer
  closed_at TIMESTAMPTZ               -- the agent took it back
);
CREATE TABLE IF NOT EXISTS notif_state (
  key TEXT PRIMARY KEY,
  read_at BIGINT NOT NULL DEFAULT 0,
  snooze_until BIGINT NOT NULL DEFAULT 0,
  done_at BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
