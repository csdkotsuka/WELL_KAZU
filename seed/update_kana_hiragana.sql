-- 既存データを保持したまま、管理者・顧客のふりがなをすべてひらがなへ更新するSQL
PRAGMA foreign_keys = ON;

UPDATE users SET name_kana = 'おおつか かずひろ' WHERE id = 't1' AND role = 'therapist';
UPDATE users SET name_kana = 'ないとう ゆうこ' WHERE id = 't2' AND role = 'therapist';

UPDATE users SET name_kana = 'にしやま' WHERE id = 'm1';
UPDATE users SET name_kana = 'ますみ' WHERE id = 'm2';
UPDATE users SET name_kana = 'よねだ' WHERE id = 'm3';
UPDATE users SET name_kana = 'たねこ' WHERE id = 'm4';
UPDATE users SET name_kana = 'ますだ' WHERE id = 'm5';
UPDATE users SET name_kana = 'ふじもと' WHERE id = 'm6';
UPDATE users SET name_kana = 'あまら' WHERE id = 'm7';
UPDATE users SET name_kana = 'よしみ' WHERE id = 'm8';
UPDATE users SET name_kana = 'ひがし かずこ' WHERE id = 'm9';
UPDATE users SET name_kana = 'おおつか ますこ' WHERE id = 'm10';
UPDATE users SET name_kana = 'ひろお' WHERE id = 'm11';
UPDATE users SET name_kana = 'ひがしはら' WHERE id = 'm12';
UPDATE users SET name_kana = 'うえだ' WHERE id = 'm13';
UPDATE users SET name_kana = 'あけみ' WHERE id = 'm14';
UPDATE users SET name_kana = 'いつこ' WHERE id = 'm15';
UPDATE users SET name_kana = 'やまぐち' WHERE id = 'm16';
UPDATE users SET name_kana = 'わたなべ' WHERE id = 'm17';
UPDATE users SET name_kana = 'ますなが' WHERE id = 'm18';
UPDATE users SET name_kana = 'くろだ つじこ' WHERE id = 'm20';
UPDATE users SET name_kana = 'きど ちとせ' WHERE id = 'm21';
UPDATE users SET name_kana = 'ひさしげ ふさこ' WHERE id = 'm23';
UPDATE users SET name_kana = 'にのみや ようこ' WHERE id = 'm24';
