-- HARMONIE — schéma D1 pour le double opt-in du livre blanc.
CREATE TABLE IF NOT EXISTS lead_contacts (
  id TEXT PRIMARY KEY,
  first_name TEXT NOT NULL,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  consent_at TEXT NOT NULL,
  consent_text_version TEXT NOT NULL DEFAULT 'leadmagnet-v1',
  confirmed_at TEXT,
  confirmation_token_hash TEXT,
  confirmation_expires_at INTEGER,
  download_token_hash TEXT,
  download_expires_at INTEGER,
  download_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_lead_contacts_created ON lead_contacts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_lead_contacts_confirmed ON lead_contacts(confirmed_at);
CREATE TABLE IF NOT EXISTS lead_request_limits (
  bucket_key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 0
);
