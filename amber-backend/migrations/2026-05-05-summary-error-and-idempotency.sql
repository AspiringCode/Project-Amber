-- Adds idempotency key + error persistence to summaries table.
-- Apply with:
--   npx wrangler d1 execute amber --remote --file=./migrations/2026-05-05-summary-error-and-idempotency.sql

ALTER TABLE summaries ADD COLUMN idempotency_key TEXT;
ALTER TABLE summaries ADD COLUMN error_code TEXT;
ALTER TABLE summaries ADD COLUMN error_message TEXT;

CREATE INDEX IF NOT EXISTS idx_summaries_idem ON summaries(idempotency_key);
