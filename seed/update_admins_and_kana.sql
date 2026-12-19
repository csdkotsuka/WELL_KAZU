-- 既存データを保持したまま、管理者アカウントの更新・追加と顧客のふりがな補完を行うSQL
PRAGMA foreign_keys = ON;

-- 管理者1: 大塚 和宏（kotsuka@creativesd.net）へ更新
UPDATE users
SET login_id = 'kotsuka@creativesd.net',
    name = '大塚 和宏',
    name_kana = 'オオツカ カズヒロ',
    nickname = 'かずひろ',
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE role = 'therapist' AND (id = 't1' OR login_id IN ('kazu&yu_wellkazu', 'kotsuka@creativesd.net'));

-- 管理者2: 内藤 裕子（masao0822yuko0616@gmail.com）を追加（既に存在する場合は更新）
INSERT INTO users (id, role, login_id, password_hash, name, name_kana, nickname, font_scale, created_at, updated_at)
VALUES (
  't2',
  'therapist',
  'masao0822yuko0616@gmail.com',
  'pbkdf2$100000$KOTzuWg+xVkGrQCC0XMztg==$Y7s8Adgp4uSFDPTSz0kGZkuZ2xaFOVTGe4mL6cFoBT8=',
  '内藤 裕子',
  'ナイトウ ユウコ',
  'ゆうこ',
  'normal',
  strftime('%Y-%m-%dT%H:%M:%fZ','now'),
  strftime('%Y-%m-%dT%H:%M:%fZ','now')
)
ON CONFLICT(id) DO UPDATE SET
  login_id = excluded.login_id,
  password_hash = excluded.password_hash,
  name = excluded.name,
  name_kana = excluded.name_kana,
  nickname = excluded.nickname,
  updated_at = excluded.updated_at;

-- 顧客のふりがなを分かる範囲で補完（既にふりがなが設定されている場合は上書きしない）
UPDATE users SET name_kana = COALESCE(name_kana, 'ニシヤマ') WHERE id = 'm1';
UPDATE users SET name_kana = COALESCE(name_kana, 'マスミ') WHERE id = 'm2';
UPDATE users SET name_kana = COALESCE(name_kana, 'ヨネダ') WHERE id = 'm3';
UPDATE users SET name_kana = COALESCE(name_kana, 'タネコ') WHERE id = 'm4';
UPDATE users SET name_kana = COALESCE(name_kana, 'マスダ') WHERE id = 'm5';
UPDATE users SET name_kana = COALESCE(name_kana, 'フジモト') WHERE id = 'm6';
UPDATE users SET name_kana = COALESCE(name_kana, 'アマラ') WHERE id = 'm7';
UPDATE users SET name_kana = COALESCE(name_kana, 'ヨシミ') WHERE id = 'm8';
UPDATE users SET name_kana = COALESCE(name_kana, 'ヒガシ カズコ') WHERE id = 'm9';
UPDATE users SET name_kana = COALESCE(name_kana, 'オオツカ マスコ') WHERE id = 'm10';
UPDATE users SET name_kana = COALESCE(name_kana, 'ヒロオ') WHERE id = 'm11';
UPDATE users SET name_kana = COALESCE(name_kana, 'ヒガシハラ') WHERE id = 'm12';
UPDATE users SET name_kana = COALESCE(name_kana, 'ウエダ') WHERE id = 'm13';
UPDATE users SET name_kana = COALESCE(name_kana, 'アケミ') WHERE id = 'm14';
UPDATE users SET name_kana = COALESCE(name_kana, 'イツコ') WHERE id = 'm15';
UPDATE users SET name_kana = COALESCE(name_kana, 'ヤマグチ') WHERE id = 'm16';
UPDATE users SET name_kana = COALESCE(name_kana, 'ワタナベ') WHERE id = 'm17';
UPDATE users SET name_kana = COALESCE(name_kana, 'マスナガ') WHERE id = 'm18';
UPDATE users SET name_kana = COALESCE(name_kana, 'クロダ ツジコ') WHERE id = 'm20';
UPDATE users SET name_kana = COALESCE(name_kana, 'キド チトセ') WHERE id = 'm21';
UPDATE users SET name_kana = COALESCE(name_kana, 'ヒサシゲ フサコ') WHERE id = 'm23';
UPDATE users SET name_kana = COALESCE(name_kana, 'ニノミヤ ヨウコ') WHERE id = 'm24';
