-- The day the client needs the job by (YYYY-MM-DD, empty = not given), for the
-- calendar and the job page.
ALTER TABLE job_meta ADD COLUMN IF NOT EXISTS deadline TEXT DEFAULT '';
