-- The AI agent's own key (only a fingerprint of it is stored). One row: making
-- a new key replaces the old one, deleting the row turns the agent off.
CREATE TABLE IF NOT EXISTS agent_key (
  id INTEGER PRIMARY KEY DEFAULT 1,
  key_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  last_used_at TIMESTAMPTZ,
  CONSTRAINT agent_key_single_row CHECK (id = 1)
);
