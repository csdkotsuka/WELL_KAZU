-- イベントのフライヤー画像保存用テーブル（R2未設定環境でもD1で完結）
CREATE TABLE IF NOT EXISTS event_flyers (
  event_id TEXT PRIMARY KEY REFERENCES events(id) ON DELETE CASCADE,
  mime TEXT NOT NULL,
  data_base64 TEXT NOT NULL,
  size INTEGER NOT NULL,
  updated_at TEXT NOT NULL
);
