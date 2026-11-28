// Made by scripts/build-migrations.mjs from netlify/database/migrations — don't edit by hand.
export const MIGRATIONS = [
  {
    "name": "001_initial_schema",
    "sql": "-- Inkable Studios Dashboard — initial schema.\n-- Mirrors the four localStorage keys the app already uses, so migrating\n-- data over is a straight mapping, not a redesign.\n\nCREATE TABLE clients (\n  id TEXT PRIMARY KEY,              -- keeps the existing 'cl_...' ids from localStorage\n  name TEXT NOT NULL,\n  phone TEXT DEFAULT '',\n  addr TEXT DEFAULT '',\n  city TEXT DEFAULT '',\n  state TEXT DEFAULT '',\n  zip TEXT DEFAULT '',\n  notes TEXT DEFAULT '',\n  log JSONB DEFAULT '[]',           -- communication log entries, same shape as today\n  updated_at TIMESTAMPTZ DEFAULT NOW()\n);\n\nCREATE TABLE projects (\n  id TEXT PRIMARY KEY,              -- keeps the existing Date.now()-based ids\n  name TEXT,\n  est_no TEXT,\n  project_num TEXT,\n  client_id TEXT REFERENCES clients(id) ON DELETE SET NULL,\n  saved_at TEXT,\n  doc_type TEXT DEFAULT 'estimate',\n  state JSONB NOT NULL,             -- the full pricerData/form blob, unchanged shape\n  exported_pdfs JSONB DEFAULT '{}', -- estimate/invoice/receipt snapshots\n  updated_at TIMESTAMPTZ DEFAULT NOW()\n);\nCREATE INDEX idx_projects_client_id ON projects(client_id);\n\nCREATE TABLE job_meta (\n  project_id TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,\n  status TEXT DEFAULT 'send',\n  tags JSONB DEFAULT '[]',\n  notes TEXT DEFAULT '',\n  install_date TEXT DEFAULT '',\n  proof_link TEXT DEFAULT '',\n  payments JSONB DEFAULT '[]',\n  updated_at TIMESTAMPTZ DEFAULT NOW()\n);\n\nCREATE TABLE pricing_settings (\n  id INTEGER PRIMARY KEY DEFAULT 1,  -- single-row table, one shop's settings\n  data JSONB NOT NULL DEFAULT '{}',\n  updated_at TIMESTAMPTZ DEFAULT NOW(),\n  CONSTRAINT single_row CHECK (id = 1)\n);\n"
  },
  {
    "name": "002_auth",
    "sql": "-- Single-row table holding the one shared password (hashed + salted,\n-- never stored in plain text). Same single-row pattern as pricing_settings.\nCREATE TABLE app_auth (\n  id INTEGER PRIMARY KEY DEFAULT 1,\n  password_hash TEXT,\n  password_salt TEXT,\n  updated_at TIMESTAMPTZ DEFAULT NOW(),\n  CONSTRAINT single_row CHECK (id = 1)\n);\n"
  },
  {
    "name": "003_lead_source_migration",
    "sql": "-- Track where a client came from — referral, social media, walk-in, etc.\n-- Optional, defaults to empty so existing clients aren't affected.\nALTER TABLE clients ADD COLUMN lead_source TEXT DEFAULT '';\n"
  },
  {
    "name": "004_expenses_migration",
    "sql": "-- Real costs recorded against a job after pricing, for when production\n-- drifts from the original estimate (extra materials, unplanned hardware,\n-- a sub charging more than quoted). Same pattern as the existing payments\n-- column — a JSONB array of {id, description, amount, date} entries.\nALTER TABLE job_meta ADD COLUMN expenses JSONB DEFAULT '[]';\n"
  },
  {
    "name": "005_exclusion_migration",
    "sql": "-- Marks a job as excluded from Reports financial totals — comped jobs,\n-- personal projects, anything that happened but shouldn't count toward\n-- the real business numbers. The job itself stays fully visible\n-- everywhere else in the app; this only affects what Reports adds up.\n--\n-- Named is_excluded rather than \"excluded\" specifically to avoid any\n-- collision with Postgres's own EXCLUDED pseudo-table used in the\n-- ON CONFLICT DO UPDATE upsert in job-meta.js.\nALTER TABLE job_meta ADD COLUMN is_excluded BOOLEAN DEFAULT FALSE;\n"
  },
  {
    "name": "006_proof_shares_migration",
    "sql": "-- Powers the client-facing proof approval page. This is intentionally a\n-- separate table from job_meta — the public page that reads/writes here\n-- has NO login and NO auth token, so it must only ever be able to touch\n-- exactly one project (the one tied to its specific token), never browse\n-- or affect anything else.\n--\n-- The token is tied to the PROJECT, not to any single proof upload — the\n-- same link keeps working even after the proof file gets replaced, always\n-- showing whatever is currently uploaded.\nCREATE TABLE proof_shares (\n  token TEXT PRIMARY KEY,\n  project_id TEXT NOT NULL UNIQUE REFERENCES projects(id) ON DELETE CASCADE,\n  created_at TIMESTAMPTZ DEFAULT NOW(),\n  first_viewed_at TIMESTAMPTZ,\n  last_viewed_at TIMESTAMPTZ,\n  view_count INTEGER DEFAULT 0,\n  response TEXT,              -- 'approved' | 'changes' | null (no response yet)\n  response_note TEXT DEFAULT '',\n  response_at TIMESTAMPTZ\n);\n"
  },
  {
    "name": "007_calendar_sync_migration",
    "sql": "-- Supports Google Calendar sync for install dates.\n--\n-- install_time is optional — a job with a date but no time syncs as an\n-- all-day calendar event. calendar_event_id tracks the Google Calendar\n-- event tied to this job, so a later date/time change updates the SAME\n-- event instead of creating a duplicate, and clearing the date removes\n-- it cleanly instead of leaving a stale event behind.\nALTER TABLE job_meta ADD COLUMN install_time TEXT DEFAULT '';\nALTER TABLE job_meta ADD COLUMN calendar_event_id TEXT DEFAULT '';\n"
  }
];
