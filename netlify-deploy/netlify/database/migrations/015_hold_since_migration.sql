-- When a job was put On Hold (milliseconds, 0 = not on hold), for the
-- "on hold for 8 months" reminder. For jobs already on hold the real date isn't
-- known, so they count from their last change: the reminder can come late, never early.
ALTER TABLE job_meta ADD COLUMN IF NOT EXISTS hold_at BIGINT DEFAULT 0;
UPDATE job_meta SET hold_at = (EXTRACT(EPOCH FROM updated_at) * 1000)::BIGINT
WHERE COALESCE(hold_at, 0) = 0 AND jsonb_typeof(tags) = 'array' AND jsonb_exists(tags, 'hold');
