-- WellnessLink 初期スキーマ（SPECIFICATION.md §4 準拠）
PRAGMA foreign_keys = ON;

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('therapist', 'member')),
  login_id TEXT UNIQUE,
  password_hash TEXT,
  member_code TEXT UNIQUE,
  invite_code TEXT UNIQUE,
  invite_expires_at TEXT,
  name TEXT NOT NULL,
  name_kana TEXT,
  nickname TEXT,
  birth_date TEXT,
  font_scale TEXT NOT NULL DEFAULT 'large' CHECK (font_scale IN ('normal', 'large', 'xlarge')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE member_profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  therapist_id TEXT REFERENCES users(id),
  gender TEXT,
  phone TEXT,
  emergency_contact TEXT,
  notes TEXT
);

CREATE TABLE member_devices (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  label TEXT,
  created_at TEXT NOT NULL,
  last_used_at TEXT NOT NULL,
  revoked_at TEXT
);
CREATE INDEX idx_member_devices_member ON member_devices(member_id);

CREATE TABLE intake_forms (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  medical_history TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(medical_history)),
  pain_areas TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(pain_areas)),
  symptoms TEXT,
  bp_systolic INTEGER,
  bp_diastolic INTEGER,
  fall_history INTEGER,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_intake_member ON intake_forms(member_id, created_at);

CREATE TABLE risk_tag_definitions (
  code TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  icon TEXT NOT NULL,
  color TEXT NOT NULL,
  avoid_moves TEXT NOT NULL CHECK (json_valid(avoid_moves)),
  alternatives TEXT NOT NULL CHECK (json_valid(alternatives)),
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE member_risk_tags (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tag_code TEXT NOT NULL REFERENCES risk_tag_definitions(code),
  source TEXT NOT NULL CHECK (source IN ('ai', 'manual')),
  source_ref TEXT,
  reason TEXT,
  confidence REAL,
  status TEXT NOT NULL CHECK (status IN ('suggested', 'approved', 'rejected')),
  created_at TEXT NOT NULL,
  reviewed_at TEXT
);
CREATE INDEX idx_member_risk_tags ON member_risk_tags(member_id, status);

CREATE TABLE exercises (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  steps TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(steps)),
  cautions TEXT NOT NULL DEFAULT '',
  illustration_key TEXT,
  video_url TEXT,
  posture TEXT NOT NULL DEFAULT 'sitting' CHECK (posture IN ('standing', 'sitting', 'lying')),
  contraindicated_tags TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(contraindicated_tags)),
  alternative_exercise_id TEXT REFERENCES exercises(id),
  default_reps INTEGER,
  default_sets INTEGER,
  default_hold_sec INTEGER
);

CREATE TABLE prescriptions (
  id TEXT PRIMARY KEY,
  member_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  therapist_id TEXT NOT NULL REFERENCES users(id),
  event_id TEXT,
  title TEXT NOT NULL,
  note TEXT,
  source TEXT NOT NULL CHECK (source IN ('manual', 'ai', 'event_broadcast', 'template')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'archived')),
  start_date TEXT,
  end_date TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_prescriptions_member ON prescriptions(member_id, status);

CREATE TABLE prescription_items (
  id TEXT PRIMARY KEY,
  prescription_id TEXT NOT NULL REFERENCES prescriptions(id) ON DELETE CASCADE,
  exercise_id TEXT NOT NULL REFERENCES exercises(id),
  reps INTEGER,
  sets INTEGER,
  hold_sec INTEGER,
  frequency TEXT,
  note TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_prescription_items ON prescription_items(prescription_id, sort_order);

CREATE TABLE events (
  id TEXT PRIMARY KEY,
  therapist_id TEXT NOT NULL REFERENCES users(id),
  type TEXT NOT NULL CHECK (type IN ('group', 'personal')),
  title TEXT NOT NULL,
  description TEXT,
  venue TEXT,
  start_at TEXT NOT NULL,
  end_at TEXT NOT NULL,
  capacity INTEGER NOT NULL DEFAULT 20,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'ongoing', 'completed', 'cancelled')),
  checkin_token TEXT NOT NULL UNIQUE,
  review_prescription_id TEXT REFERENCES prescriptions(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_events_start ON events(start_at);

CREATE TABLE event_participants (
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  member_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('reserved', 'waitlisted', 'cancelled', 'attended', 'absent')),
  reserved_at TEXT NOT NULL,
  checked_in_at TEXT,
  checkin_method TEXT CHECK (checkin_method IN ('qr', 'manual')),
  PRIMARY KEY (event_id, member_id)
);
CREATE INDEX idx_event_participants_member ON event_participants(member_id, status);

CREATE TABLE posture_assessments (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_id TEXT REFERENCES events(id),
  phase TEXT NOT NULL CHECK (phase IN ('before', 'after', 'single')),
  front_image_key TEXT,
  side_image_key TEXT,
  analysis TEXT CHECK (analysis IS NULL OR json_valid(analysis)),
  landmarks TEXT CHECK (landmarks IS NULL OR json_valid(landmarks)),
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL
);
CREATE INDEX idx_posture_member ON posture_assessments(member_id, created_at);

CREATE TABLE posture_reports (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_id TEXT REFERENCES events(id),
  before_id TEXT NOT NULL REFERENCES posture_assessments(id),
  after_id TEXT NOT NULL REFERENCES posture_assessments(id),
  comment_member TEXT NOT NULL DEFAULT '',
  comment_therapist TEXT NOT NULL DEFAULT '',
  metrics_diff TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(metrics_diff)),
  shared_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_posture_reports_member ON posture_reports(member_id, created_at);

CREATE TABLE karte_records (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  therapist_id TEXT NOT NULL REFERENCES users(id),
  event_id TEXT REFERENCES events(id),
  transcript TEXT NOT NULL DEFAULT '',
  audio_key TEXT,
  soap_s TEXT NOT NULL DEFAULT '',
  soap_o TEXT NOT NULL DEFAULT '',
  soap_a TEXT NOT NULL DEFAULT '',
  soap_p TEXT NOT NULL DEFAULT '',
  measurements TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(measurements)),
  contraindications TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(contraindications)),
  ai_generated INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_karte_member ON karte_records(member_id, created_at);

CREATE TABLE exercise_logs (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  prescription_id TEXT NOT NULL REFERENCES prescriptions(id) ON DELETE CASCADE,
  log_date TEXT NOT NULL,
  completed_item_ids TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(completed_item_ids)),
  is_completed INTEGER NOT NULL DEFAULT 0,
  pain_nrs INTEGER CHECK (pain_nrs IS NULL OR pain_nrs BETWEEN 0 AND 10),
  comment TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (member_id, prescription_id, log_date)
);
CREATE INDEX idx_exercise_logs_member ON exercise_logs(member_id, log_date);

CREATE TABLE feed_posts (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  exercise_log_id TEXT UNIQUE REFERENCES exercise_logs(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  streak_days INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_feed_posts_created ON feed_posts(created_at);

CREATE TABLE cheers (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES feed_posts(id) ON DELETE CASCADE,
  from_member_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  stamp TEXT NOT NULL CHECK (stamp IN ('clap', 'muscle', 'flower', 'fire')),
  seen_at TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (post_id, from_member_id, stamp)
);

CREATE TABLE media_objects (
  key TEXT PRIMARY KEY,
  owner_member_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('posture', 'audio', 'illustration')),
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE ai_jobs (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('posture', 'compare', 'karte', 'risk', 'prescription', 'transcribe')),
  member_id TEXT,
  model TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('ok', 'error', 'mock')),
  latency_ms INTEGER,
  error TEXT,
  created_at TEXT NOT NULL
);
