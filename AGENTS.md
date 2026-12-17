# AGENTS.md — WellnessLink 開発ルール

本ファイルは WellnessLink（ウェルネスリンク）の開発に関わるすべてのAIエージェント・開発者が従うルールです。
仕様の詳細は [`SPECIFICATION.md`](./SPECIFICATION.md) を参照してください。

---

## 1. 対話・ドキュメントのルール

- ユーザーとの対話、コミットメッセージ本文、PR説明、ドキュメントは **日本語** で記述する。
- コード上の識別子（変数名・関数名・型名・テーブル名・カラム名）は **英語**（`camelCase` / `PascalCase` / DBは `snake_case`）。
- UI文言は日本語。専門用語には必要に応じて平易な補足を付ける（例：「円背（えんぱい：背中が丸くなる姿勢）」）。
- 仕様変更が発生した場合は、実装より先に `SPECIFICATION.md` を更新する。
- 不明点・医療的判断が絡む仕様は推測で実装せず、ユーザーに確認する。

## 2. 技術スタック（固定）

| 層 | 採用技術 |
|---|---|
| フロントエンド | React 18 + TypeScript + Vite + Tailwind CSS v4 + React Router |
| API | Cloudflare Pages Functions + Hono（`functions/api/[[route]].ts` に集約） |
| DB | Cloudflare D1（SQLite）。マイグレーションは `migrations/NNNN_*.sql` |
| ストレージ | Cloudflare R2（姿勢写真・音声）。ローカルは `wrangler pages dev` のローカルR2（Miniflare）を使用 |
| AI | Google Gemini API（`@google/genai`）。キーは `GEMINI_API_KEY`（サーバー側のみ） |
| CI/CD | GitHub → Cloudflare Pages 自動デプロイ |

新しい依存パッケージの追加は最小限にし、追加理由をPR/コミットに明記する。

## 3. TypeScript 厳格モード

- `tsconfig` は `"strict": true` に加え以下を有効化する：
  `noUncheckedIndexedAccess`, `noImplicitOverride`, `noFallthroughCasesInSwitch`, `exactOptionalPropertyTypes`, `noUnusedLocals`, `noUnusedParameters`。
- **`any` 禁止**。外部入力は `unknown` で受けて **Zod** でバリデーションしてから使う（API入力・Gemini応答・localStorage）。
- `as` による型アサーションは原則禁止（DOM要素取得など不可避な場合のみコメント付きで許可）。
- 非nullアサーション `!` は禁止。
- フロント・API間の型は `shared/` 配下の共通型・Zodスキーマを単一の情報源とする。
- `npm run typecheck` と `npm run build` が通らない状態でコミットしない。

## 4. UI / アクセシビリティ基準（シニア層対応）

WellnessLink の参加者は60〜80代が中心となることを前提とする。

### 4.1 文字・コントラスト
- 本文の最小フォントサイズ：**参加者画面 18px（`text-lg`）以上**、セラピスト画面 16px（`text-base`）以上。
- 補足テキストでも **14px 未満は使用禁止**（バッジ等の装飾を除く）。
- コントラスト比：本文 **7:1 以上（WCAG AAA）**、大きな文字・UI部品 4.5:1 以上。
  - 本文色は `slate-900` / `slate-800`、補足は `slate-600` 以上の濃さ（`slate-400/500` を本文に使わない）。
- 情報を **色だけで伝えない**（リスクタグは色＋アイコン＋文字ラベル）。

### 4.2 操作性
- タップ領域は **最小 48×48px**、主要ボタン（完了・チェックイン等）は **高さ 64px 以上**。
- 隣接するタップ要素の間隔は 8px 以上。
- 1画面1主要アクション。取り消し可能な操作にはトースト＋「元に戻す」を用意。
- 長押し・スワイプ・ダブルタップのみに依存する操作を作らない。

### 4.3 セマンティクス
- ランドマーク（`header` / `nav` / `main`）、見出し階層（`h1`→`h2`）を正しく使う。
- すべての画像に `alt`、アイコンボタンに `aria-label`。
- フォーム要素には必ず `<label>` を関連付ける。エラーは `aria-live="polite"` で通知。
- フォーカスリングを消さない（`focus-visible:ring-4`）。
- `prefers-reduced-motion` を尊重し、アニメーションを抑制する。
- 画面の拡大（ピンチズーム）を禁止しない（`user-scalable=no` を使わない）。

### 4.4 印刷
- 印刷用シートは `@media print` で最適化し、A4縦・余白10mm・背景グラデーション/ナビ非表示・本文 16pt 以上。

### 4.5 共通UI・開発運用ルール（毎回確認）
- **完了時プッシュ**：作業が終わり検証が完了したら、必ずリモートリポジトリへ `git push` する。
- **モーダル（フローティングウィンドウ）**：必ず `Escape` キー押下、または背景（オーバーレイ）クリックで閉じられるようにする。
- **下部メニュー**：ページ下部のナビゲーションメニューはフッタに固定（`fixed`）する。
- **情報量と文字サイズ**：1画面の情報量は最小限にしてシンプルに保ち、文字サイズは大きめにする。

## 5. デザインシステム（既存アプリの雰囲気を踏襲）

参考：`k-y-core`（かずひろ＆ゆうアプリ）、Cheer / Alignment / VoiceKarte。

- **背景**：淡いパステルのラジアルグラデーション（sky / violet / emerald）＋ `#f4f7fb`。
- **カード**：`liquid-glass`（半透明白＋`backdrop-blur(24px)`＋白ボーダー＋柔らかい影）、角丸 `rounded-3xl`。
- **ボタン**：主要 = `bg-slate-900 text-white rounded-2xl font-extrabold`、副 = `bg-white/80 text-slate-800`。
- **見出し**：`font-black text-slate-900`。ラベル：`font-extrabold text-slate-700`。
- **フォント**：`-apple-system, "Hiragino Sans", "Noto Sans JP", sans-serif`。
- **下部タブバー**（モバイル）：`liquid-glass-bar` のフローティングバー。
- リスクタグ色：膝=amber、腰・円背=orange、血圧・めまい=rose、バランス=violet、その他=sky（必ずアイコン併記）。
- 背景のぼかしで文字のコントラストが落ちる場合は、カードの不透明度を上げてコントラスト基準を優先する。

## 6. 医療・個人情報の取り扱い

- 姿勢写真・カルテ・問診は **要配慮個人情報** として扱う。
- R2オブジェクトは非公開。画像・音声は認証済みAPI経由（権限チェック後）でのみ配信する。
- 参加者は **自分のデータのみ** 閲覧可。コミュニティ（拍手）タイムラインには **名前（ニックネーム）・実施した自主トレ名・応援** のみを表示し、リスクタグ・カルテ・写真は絶対に出さない。
- Geminiへ送信するデータは分析に必要な最小限とし、氏名・連絡先は送らない（会員IDのみ）。
- AIの出力は **「参考情報」** と明示し、最終判断はセラピストが行う UI にする（AI提案は「承認」操作を経て確定）。
- ログ（`console.log`）に個人情報・画像データ・APIキーを出力しない。
- `GEMINI_API_KEY` が未設定の場合は、決定的なモック応答を返して開発を継続できるようにする。

## 7. コーディング規約

- コンポーネントは関数コンポーネント＋Hooks。1ファイル250行を目安に分割。
- ディレクトリ：
  ```
  src/            フロントエンド（pages/ components/ hooks/ lib/）
  functions/api/  Hono API（routes/ services/ lib/）
  shared/         共通型・Zodスキーマ・定数（リスクタグ定義など）
  migrations/     D1マイグレーション
  seed/           シードデータ
  ```
- API レスポンスは `{ data }` / `{ error: { code, message } }` の形に統一。
- 日時はDBにISO8601（UTC）で保存し、表示時に `Asia/Tokyo` へ変換。
- 文字列の SQL 連結禁止。必ず `prepare().bind()` を使う。

## 8. 検証手順（完了の定義）

1. `npm run typecheck` がエラー0
2. `npm run build` が成功
3. `npm run db:migrate:local && npm run db:seed:local` が成功
4. `npm run dev`（`wrangler pages dev`）でセラピスト／参加者の主要導線をブラウザ確認
