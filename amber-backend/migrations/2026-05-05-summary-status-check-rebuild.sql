-- Rebuild summaries so the status CHECK constraint accepts the AI UX lifecycle states.
-- This preserves existing rows and the additive idempotency/error columns.

CREATE TABLE IF NOT EXISTS summaries_new (
  session_id TEXT PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK(status IN ('draft','final','pending','idle','registering','generating','persisting','error','cancelled')),
  sections_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  idempotency_key TEXT,
  error_code TEXT,
  error_message TEXT
);

INSERT OR REPLACE INTO summaries_new (
  session_id,
  status,
  sections_json,
  updated_at,
  input_tokens,
  output_tokens,
  idempotency_key,
  error_code,
  error_message
)
SELECT
  session_id,
  status,
  sections_json,
  updated_at,
  input_tokens,
  output_tokens,
  idempotency_key,
  error_code,
  error_message
FROM summaries;

DROP TABLE summaries;
ALTER TABLE summaries_new RENAME TO summaries;
CREATE INDEX IF NOT EXISTS idx_summaries_idem ON summaries(idempotency_key);
