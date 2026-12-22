-- 0010: 会場住所・姿勢6方向画像・フィードメッセージ・パーソナル初回問診票

-- 1. イベント会場の住所（Google マップ ルート案内用）
ALTER TABLE events ADD COLUMN venue_address TEXT;

-- 2. 姿勢評価の6方向撮影（背面・両上肢挙上 正面/側面/背面を追加）
ALTER TABLE posture_assessments ADD COLUMN back_image_key TEXT;
ALTER TABLE posture_assessments ADD COLUMN raise_front_image_key TEXT;
ALTER TABLE posture_assessments ADD COLUMN raise_side_image_key TEXT;
ALTER TABLE posture_assessments ADD COLUMN raise_back_image_key TEXT;

-- 3. みんなのフィードへの応援メッセージ（新着バッジ用 seen_at 付き）
CREATE TABLE IF NOT EXISTS feed_comments (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES feed_posts(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  seen_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_feed_comments_post ON feed_comments(post_id, created_at);
CREATE INDEX IF NOT EXISTS idx_feed_comments_unseen ON feed_comments(seen_at);

-- 4. パーソナルレッスン 初回問診票
CREATE TABLE IF NOT EXISTS personal_intakes (
  member_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  data_json TEXT NOT NULL,
  agreed_at TEXT,
  updated_at TEXT NOT NULL
);
