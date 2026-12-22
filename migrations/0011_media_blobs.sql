-- 0011: R2未設定時に姿勢写真等をD1へフォールバック保存するテーブル
CREATE TABLE IF NOT EXISTS media_blobs (
  key TEXT PRIMARY KEY,
  data_base64 TEXT NOT NULL,
  created_at TEXT NOT NULL
);
