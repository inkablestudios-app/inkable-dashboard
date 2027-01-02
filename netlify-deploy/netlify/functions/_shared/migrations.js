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
  },
  {
    "name": "008_estimate_visual_checkout_migration",
    "sql": "-- estimate_visual_link: a Drive file (usually a PDF) of estimate graphics,\n-- e.g. the car with the wrap areas marked. Shown on the client page next to\n-- the estimate, before any proof exists, with no approve/reject buttons.\n--\n-- checkout_session_id: the most recent Stripe Checkout started from a\n-- client link. Starting a new one cancels the previous unfinished one, so\n-- an old tab can't be used to pay the same deposit twice.\nALTER TABLE job_meta ADD COLUMN IF NOT EXISTS estimate_visual_link TEXT DEFAULT '';\nALTER TABLE proof_shares ADD COLUMN IF NOT EXISTS checkout_session_id TEXT DEFAULT '';\n"
  },
  {
    "name": "009_status_time_migration",
    "sql": "-- When the job's status last changed (milliseconds since 1970), from\n-- whichever side changed it: the Dashboard or the client approving /\n-- requesting changes on their page. A save carrying an OLDER status time\n-- (e.g. from a Dashboard tab that hadn't synced yet) no longer puts the\n-- status back.\nALTER TABLE job_meta ADD COLUMN IF NOT EXISTS status_at BIGINT DEFAULT 0;\n"
  },
  {
    "name": "010_client_email_migration",
    "sql": "-- Client email address, used by the \"Email link\" button in a job's window.\nALTER TABLE clients ADD COLUMN IF NOT EXISTS email TEXT DEFAULT '';\n"
  },
  {
    "name": "011_estimate_acceptance_migration",
    "sql": "-- A client accepting the ESTIMATE on their page (separate from approving a\n-- proof): the name they typed as a signature, when, and the total they\n-- accepted. If the estimate's total changes afterwards, the acceptance no\n-- longer matches and the client is asked to accept again.\nALTER TABLE proof_shares ADD COLUMN IF NOT EXISTS estimate_accepted_at TIMESTAMPTZ;\nALTER TABLE proof_shares ADD COLUMN IF NOT EXISTS estimate_accepted_name TEXT DEFAULT '';\nALTER TABLE proof_shares ADD COLUMN IF NOT EXISTS estimate_accepted_total NUMERIC;\n"
  },
  {
    "name": "012_client_prefs_migration",
    "sql": "-- Per-client pricing and billing settings (tax-exempt + certificate, discount,\n-- deposit, payment terms, estimate terms), as one JSON object.\nALTER TABLE clients ADD COLUMN IF NOT EXISTS prefs JSONB DEFAULT '{}'::jsonb;\n"
  },
  {
    "name": "013_agent_key_migration",
    "sql": "-- The AI agent's own key (only a fingerprint of it is stored). One row: making\n-- a new key replaces the old one, deleting the row turns the agent off.\nCREATE TABLE IF NOT EXISTS agent_key (\n  id INTEGER PRIMARY KEY DEFAULT 1,\n  key_hash TEXT NOT NULL,\n  created_at TIMESTAMPTZ DEFAULT NOW(),\n  last_used_at TIMESTAMPTZ,\n  CONSTRAINT agent_key_single_row CHECK (id = 1)\n);\n"
  },
  {
    "name": "014_notifications_migration",
    "sql": "-- Notifications shared by every device.\n-- notifications: what the AI agent tells or asks the owner (project_id is\n-- empty for a new email that isn't a job yet). notif_state: what the owner did\n-- with any notification, including the ones the Dashboard works out by itself\n-- (payments, signatures, reminders...), by key.\nCREATE TABLE IF NOT EXISTS notifications (\n  id TEXT PRIMARY KEY,\n  project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,\n  kind TEXT NOT NULL,                 -- 'question' | 'todo' | 'news'\n  client TEXT NOT NULL DEFAULT '',\n  body TEXT NOT NULL,\n  options JSONB NOT NULL DEFAULT '[]'::jsonb,\n  link TEXT NOT NULL DEFAULT '',\n  created_at TIMESTAMPTZ DEFAULT NOW(),\n  answer TEXT,\n  answered_at TIMESTAMPTZ,\n  agent_seen_at TIMESTAMPTZ,          -- the agent has read the answer\n  closed_at TIMESTAMPTZ               -- the agent took it back\n);\nCREATE TABLE IF NOT EXISTS notif_state (\n  key TEXT PRIMARY KEY,\n  read_at BIGINT NOT NULL DEFAULT 0,\n  snooze_until BIGINT NOT NULL DEFAULT 0,\n  done_at BIGINT NOT NULL DEFAULT 0,\n  updated_at TIMESTAMPTZ DEFAULT NOW()\n);\n"
  },
  {
    "name": "015_hold_since_migration",
    "sql": "-- When a job was put On Hold (milliseconds, 0 = not on hold), for the\n-- \"on hold for 8 months\" reminder. For jobs already on hold the real date isn't\n-- known, so they count from their last change: the reminder can come late, never early.\nALTER TABLE job_meta ADD COLUMN IF NOT EXISTS hold_at BIGINT DEFAULT 0;\nUPDATE job_meta SET hold_at = (EXTRACT(EPOCH FROM updated_at) * 1000)::BIGINT\nWHERE COALESCE(hold_at, 0) = 0 AND jsonb_typeof(tags) = 'array' AND jsonb_exists(tags, 'hold');\n"
  },
  {
    "name": "016_notification_email_migration",
    "sql": "-- Which client email a notification is about: everything from one email shows\n-- as one notification. Empty on older ones, which are grouped by their link.\nALTER TABLE notifications ADD COLUMN IF NOT EXISTS email_id TEXT NOT NULL DEFAULT '';\n"
  },
  {
    "name": "017_proof_opens_migration",
    "sql": "-- When the client opened the CURRENT proof. The client link is the same from\n-- estimate to payment, so \"the link was opened\" doesn't say they saw the proof:\n-- these belong to the proof file in proof_open_link and start over with a new one.\nALTER TABLE proof_shares ADD COLUMN IF NOT EXISTS proof_open_link TEXT DEFAULT '';\nALTER TABLE proof_shares ADD COLUMN IF NOT EXISTS proof_first_open_at TIMESTAMPTZ;\nALTER TABLE proof_shares ADD COLUMN IF NOT EXISTS proof_last_open_at TIMESTAMPTZ;\nALTER TABLE proof_shares ADD COLUMN IF NOT EXISTS proof_open_count INTEGER DEFAULT 0;\n-- What the client ticked when approving ('spelling,sizes,colors').\nALTER TABLE proof_shares ADD COLUMN IF NOT EXISTS approval_checks TEXT DEFAULT '';\n-- How many times the client asked for changes on their page (2 revisions are included).\nALTER TABLE proof_shares ADD COLUMN IF NOT EXISTS changes_count INTEGER DEFAULT 0;\nUPDATE proof_shares SET changes_count = 1 WHERE response = 'changes' AND COALESCE(changes_count, 0) = 0;\n"
  },
  {
    "name": "018_accept_by_paying_migration",
    "sql": "-- Paying accepts the estimate. estimate_accepted_terms: the terms as they read\n-- when the client accepted. checkout_accept: what the client saw when they\n-- opened the checkout (session, name, total, terms). It becomes the acceptance\n-- when Stripe reports that checkout as paid, and counts for nothing otherwise.\nALTER TABLE proof_shares ADD COLUMN IF NOT EXISTS estimate_accepted_terms TEXT DEFAULT '';\nALTER TABLE proof_shares ADD COLUMN IF NOT EXISTS checkout_accept JSONB;\n"
  },
  {
    "name": "019_final_payment_migration",
    "sql": "-- charges: what's added to a job's last payment on top of its estimate (the\n-- extra revisions), as a list of {id, amount, date}. Kept apart from the\n-- estimate, so the price the client accepted doesn't change.\n--\n-- pay_mails: when the final invoice (id \"invoice\") and each payment reminder\n-- were sent, as a list of {id, at}. The days before a payment is late count\n-- from these.\nALTER TABLE job_meta ADD COLUMN IF NOT EXISTS charges JSONB DEFAULT '[]';\nALTER TABLE job_meta ADD COLUMN IF NOT EXISTS pay_mails JSONB DEFAULT '[]';\n"
  },
  {
    "name": "020_deadline_migration",
    "sql": "-- The day the client needs the job by (YYYY-MM-DD, empty = not given), for the\n-- calendar and the job page.\nALTER TABLE job_meta ADD COLUMN IF NOT EXISTS deadline TEXT DEFAULT '';\n"
  }
];
