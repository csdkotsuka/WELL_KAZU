-- 全顧客（member）の文字サイズを標準（normal）に統一するSQL
UPDATE users
SET font_scale = 'normal',
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE role = 'member'
  AND font_scale != 'normal';
