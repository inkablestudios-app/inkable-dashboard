-- Paying accepts the estimate. estimate_accepted_terms: the terms as they read
-- when the client accepted. checkout_accept: what the client saw when they
-- opened the checkout (session, name, total, terms). It becomes the acceptance
-- when Stripe reports that checkout as paid, and counts for nothing otherwise.
ALTER TABLE proof_shares ADD COLUMN IF NOT EXISTS estimate_accepted_terms TEXT DEFAULT '';
ALTER TABLE proof_shares ADD COLUMN IF NOT EXISTS checkout_accept JSONB;
