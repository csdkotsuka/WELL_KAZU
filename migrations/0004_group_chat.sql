-- 体操グループチャットメッセージ
CREATE TABLE IF NOT EXISTS event_chat_messages (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_event_chat_event_created ON event_chat_messages(event_id, created_at DESC);
