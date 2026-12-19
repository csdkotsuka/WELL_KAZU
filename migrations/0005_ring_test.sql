-- 定期評価（体力測定）に指輪っかテスト（つく=Y / つかない=N）を追加
ALTER TABLE periodic_evaluations ADD COLUMN ring_test TEXT CHECK (ring_test IS NULL OR ring_test IN ('Y', 'N'));
