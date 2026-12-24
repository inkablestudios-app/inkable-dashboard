-- When the client opened the CURRENT proof. The client link is the same from
-- estimate to payment, so "the link was opened" doesn't say they saw the proof:
-- these belong to the proof file in proof_open_link and start over with a new one.
ALTER TABLE proof_shares ADD COLUMN IF NOT EXISTS proof_open_link TEXT DEFAULT '';
ALTER TABLE proof_shares ADD COLUMN IF NOT EXISTS proof_first_open_at TIMESTAMPTZ;
ALTER TABLE proof_shares ADD COLUMN IF NOT EXISTS proof_last_open_at TIMESTAMPTZ;
ALTER TABLE proof_shares ADD COLUMN IF NOT EXISTS proof_open_count INTEGER DEFAULT 0;
-- What the client ticked when approving ('spelling,sizes,colors').
ALTER TABLE proof_shares ADD COLUMN IF NOT EXISTS approval_checks TEXT DEFAULT '';
-- How many times the client asked for changes on their page (2 revisions are included).
ALTER TABLE proof_shares ADD COLUMN IF NOT EXISTS changes_count INTEGER DEFAULT 0;
UPDATE proof_shares SET changes_count = 1 WHERE response = 'changes' AND COALESCE(changes_count, 0) = 0;
