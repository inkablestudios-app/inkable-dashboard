-- charges: what's added to a job's last payment on top of its estimate (the
-- extra revisions), as a list of {id, amount, date}. Kept apart from the
-- estimate, so the price the client accepted doesn't change.
--
-- pay_mails: when the final invoice (id "invoice") and each payment reminder
-- were sent, as a list of {id, at}. The days before a payment is late count
-- from these.
ALTER TABLE job_meta ADD COLUMN IF NOT EXISTS charges JSONB DEFAULT '[]';
ALTER TABLE job_meta ADD COLUMN IF NOT EXISTS pay_mails JSONB DEFAULT '[]';
