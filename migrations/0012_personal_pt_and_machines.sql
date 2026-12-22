-- 0012: パーソナル理学的検査メモ & PSPOマシン負荷記録

CREATE TABLE IF NOT EXISTS personal_pt_evals (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_id TEXT REFERENCES events(id) ON DELETE SET NULL,
  eval_date TEXT NOT NULL,
  note TEXT NOT NULL,
  created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_personal_pt_evals_member ON personal_pt_evals(member_id, eval_date);

CREATE TABLE IF NOT EXISTS machine_load_logs (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  machine_id TEXT NOT NULL,
  log_date TEXT NOT NULL,
  load_value TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(member_id, machine_id, log_date)
);
CREATE INDEX IF NOT EXISTS idx_machine_load_logs_member ON machine_load_logs(member_id, log_date);
