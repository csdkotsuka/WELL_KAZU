-- Cheer 統合機能: 日次コンディション記録・定期評価（体力測定）

CREATE TABLE IF NOT EXISTS daily_condition_logs (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  log_date TEXT NOT NULL,
  condition INTEGER CHECK (condition BETWEEN 1 AND 5),
  weather TEXT,
  fatigue INTEGER CHECK (fatigue BETWEEN 0 AND 10),
  pain_nrs INTEGER CHECK (pain_nrs BETWEEN 0 AND 10),
  steps INTEGER,
  memo TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(member_id, log_date)
);
CREATE INDEX IF NOT EXISTS idx_daily_condition_member_date ON daily_condition_logs(member_id, log_date DESC);

CREATE TABLE IF NOT EXISTS periodic_evaluations (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  therapist_id TEXT NOT NULL REFERENCES users(id),
  eval_date TEXT NOT NULL,
  cs30 INTEGER,
  grip_r REAL,
  grip_l REAL,
  one_leg_r REAL,
  one_leg_l REAL,
  tug REAL,
  advice TEXT,
  next_goal TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_periodic_eval_member_date ON periodic_evaluations(member_id, eval_date DESC);
