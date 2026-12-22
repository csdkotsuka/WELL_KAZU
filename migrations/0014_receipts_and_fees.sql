-- 0014: イベント参加費・パーソナル時間単価設定・領収書発行履歴
PRAGMA foreign_keys = ON;

ALTER TABLE events ADD COLUMN fee INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES
  ('personal_hourly_rate', '6000', strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  ('issuer_postal_code', '790-0931', strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  ('issuer_address', '愛媛県松山市西石井1-9-27 グランジュール505号', strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  ('issuer_name', '大塚和宏', strftime('%Y-%m-%dT%H:%M:%fZ','now'));

CREATE TABLE IF NOT EXISTS receipts (
  id TEXT PRIMARY KEY,
  receipt_number TEXT NOT NULL UNIQUE,
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  member_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_name TEXT NOT NULL,
  amount INTEGER NOT NULL,
  description TEXT NOT NULL,
  issued_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(event_id, member_id)
);
CREATE INDEX IF NOT EXISTS idx_receipts_member ON receipts(member_id, issued_at DESC);
