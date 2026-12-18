# WellnessLink（ウェルネスリンク）

理学療法士が健康体操イベント（集団体操）およびパーソナルトレーニングの指導・顧客管理を行う統合Webアプリケーションです。

- **本番URL**: https://well-kazu.inteve-cloud.com/
- **仕様書**: [`SPECIFICATION.md`](./SPECIFICATION.md)
- **開発ルール**: [`AGENTS.md`](./AGENTS.md)

## 主な機能

1. **イベント管理**: 集団体操・パーソナルの日程作成、定員・キャンセル待ち、会場受付QRチェックイン、本日の復習メニュー一括配信（禁忌種目の自動置換）。
2. **リスク・症状別グループ分けサポート**: 問診・カルテ・姿勢分析からAIがリスクタグを提案（承認制）。イベント当日にリスク別グルーピングと「避ける動き／代替案」をハイライト表示。
3. **姿勢分析 ＆ Before/After 即時比較レポート**: 正面・側面撮影＋ガイドライン表示、Gemini 4 Hydrogen による解説生成・参加者への共有。
4. **音声カルテ ＆ 統合タイムライン**: Web Speech API＋GeminiによるSOAP構造化・禁忌判定。集団・パーソナル・姿勢・自主トレ実施を1本の時系列で表示。
5. **自主トレ応援 ＆ A4印刷チェックリスト ＆ 仲間の拍手**: シニア向け大文字UI・A4印刷シート（動画QR＋31日カレンダー）・同じ教室仲間との拍手スタンプ機能。
6. **QRコードのみの参加者ログイン**: 初回QR読取で会員ID（`WL-XXXX`）を発行し端末に記憶、2回目以降は自動ログイン。

## ローカル開発手順

```bash
npm install
cp .dev.vars.example .dev.vars
# 必要に応じて .dev.vars に GEMINI_API_KEY を設定（未設定時はモック応答で動作）

npm run db:reset:local
npm run build
npm run preview
```

### デモアカウント

- **セラピスト**: ID `therapist` / PW `demo1234`（`/login` の「セラピスト」タブ）
- **参加者（招待QR例）**: `/q/i/inv-demo-0001`（山田 花子 / `WL-0001`）
- **会場受付QR例**: `/q/e/demo-checkin-token-0001`（いきいき健康体操教室 第2回）
