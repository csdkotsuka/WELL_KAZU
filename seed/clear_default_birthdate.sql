-- デフォルト値で入っていた生年月日（1955-01-01 = 71歳）をクリアするSQL
UPDATE users
SET birth_date = NULL,
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE role = 'member'
  AND birth_date = '1955-01-01';
