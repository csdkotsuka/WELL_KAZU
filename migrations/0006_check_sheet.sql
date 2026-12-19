-- 美尻体操 30日チェック票
CREATE TABLE IF NOT EXISTS check_sheet_goals (
  member_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  goal_text TEXT NOT NULL DEFAULT '',
  start_date TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS check_sheet_entries (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day_number INTEGER NOT NULL CHECK (day_number BETWEEN 1 AND 30),
  checked_date TEXT,
  items TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(items)),
  updated_at TEXT NOT NULL,
  UNIQUE(member_id, day_number)
);
CREATE INDEX IF NOT EXISTS idx_check_sheet_member_day ON check_sheet_entries(member_id, day_number);
