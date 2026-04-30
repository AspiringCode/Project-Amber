-- Amber backend D1 schema (Phase 0/1)
-- Run locally:  wrangler d1 execute amber --local  --file=./schema.sql
-- Run on prod:  wrangler d1 execute amber --remote --file=./schema.sql

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  client_session_id TEXT NOT NULL,
  owner TEXT NOT NULL,
  project_id TEXT NOT NULL,
  title TEXT NOT NULL,
  start_context TEXT,
  template_id TEXT,
  template_fields_json TEXT,
  started_at INTEGER NOT NULL,
  finalized_at INTEGER,
  UNIQUE(owner, client_session_id)
);

CREATE INDEX IF NOT EXISTS idx_sessions_owner ON sessions(owner, started_at);

CREATE TABLE IF NOT EXISTS summaries (
  session_id TEXT PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK(status IN ('draft','final','pending')),
  sections_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS token_usage (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner TEXT NOT NULL,
  day TEXT NOT NULL,
  model TEXT NOT NULL,
  input_tokens INTEGER NOT NULL,
  output_tokens INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_token_usage_owner_day ON token_usage(owner, day);
