# SPECIFICATION.md — WELL_KAZU（WellnessLink）仕様書

> バージョン: 0.2（3アプリ統合・骨格整理） / 最終更新: 2026-12-19

理学療法士が「集団体操イベント」と「パーソナルトレーニング」の指導・顧客管理を一元化する統合Webアプリ。
既存アプリ **Alignment（姿勢分析）/ VoiceKarte（音声カルテ・検査表）/ Cheer（自主トレ応援・体調記録・定期評価）** の主要構造を、**イベントを軸** に統合する。

> [!NOTE]
> デプロイ構成は Cloudflare Workers + Static Assets（`server/worker.ts` → `server/app.ts`）に統一。旧 `functions/api/[[route]].ts` は削除して二重管理を解消する。

---

## 1. システム構成

```mermaid
flowchart LR
  subgraph Client["ブラウザ（React + Vite SPA）"]
    T["セラピスト画面 /t/*"]
    M["参加者画面 /m/*"]
    WS["Web Speech API"]
    CAM["カメラ / ファイル選択"]
  end
  subgraph CF["Cloudflare Pages"]
    STATIC["静的アセット dist/"]
    FN["Pages Functions + Hono /api/*"]
  end
  D1[("D1 SQLite")]
  R2[("R2 写真・音声")]
  GEM["Gemini API (@google/genai)"]
  GH["GitHub main"] -- "自動デプロイ" --> CF
  T & M --> STATIC
  T & M -- "fetch JSON" --> FN
  FN --> D1
  FN --> R2
  FN --> GEM
```

| 項目 | 内容 |
|---|---|
| 本番URL | https://well-kazu.inteve-cloud.com/ |
| ルーティング | `/api/*` → `functions/api/[[route]].ts`（Hono）、それ以外 → SPA（`index.html` フォールバック） |
| バインディング | `DB`（D1）, `MEDIA`（R2）, `GEMINI_API_KEY`（Secret）, `GEMINI_MODEL`（既定 **`gemini-4-hydrogen`**＝Gemini 4 Hydrogen）, `SESSION_SECRET`（Secret） |
| ローカル開発 | `vite`（UI）＋ `wrangler pages dev`（Functions/D1/R2 をMiniflareでローカル実行）。Geminiキー未設定時はモック応答 |
| セラピスト認証 | ログインID＋パスワード（PBKDF2ハッシュ）／Passkey → HttpOnly Cookie の署名付きセッション（HMAC-JWT, 有効期限14日） |
| 参加者認証 | **LINEログイン / Googleログイン / メールアドレス＋パスワード（＋パスワード再設定）**。UUID（`users.id`）を軸に識別。ダミーログインはプルダウン形式で維持。設定手順は [`docs/AUTH_SETUP.md`](./docs/AUTH_SETUP.md) |
| 表示名ルール | 顧客側：ニックネーム優先（未設定時はお名前） ／ 管理者側：`ニックネーム（フルネーム）` |
| 通知基盤 | メール（Resend API）＋ LINE公式アカウント（Messaging API Push）。未設定時はモック送信＋`notification_logs` に記録 |

### 1.1 参加者のQRログインとID連携

```mermaid
sequenceDiagram
  participant P as 参加者スマホ
  participant API as API
  participant DB as D1
  P->>API: QR読取（会場QR /q/e/:token または 個人招待QR /q/i/:code）
  API->>DB: 端末Cookie(device_token)を照合
  alt 初回（未連携の端末）
    API-->>P: 初回登録画面（お名前・ニックネーム・生年月日）※招待QRは登録済みのため確認のみ
    P->>API: 登録
    API->>DB: users作成・会員ID発行（例 WL-4827）・member_devices に端末登録
    API-->>P: 「あなたのIDは WL-4827 です」表示＋長期Cookie(1年)＋localStorageにID保存
  else 2回目以降（連携済み端末）
    API-->>P: 自動ログイン（「〇〇さん、おかえりなさい」）＋会場QRならワンタップでチェックイン
  end
```

- **会員ID**：`WL-` ＋数字4桁（読み上げやすく、紙にも書きやすい）。初回QR読取時に発行し、画面と印刷シートに大きく表示。
- **端末連携**：初回読取時に推測不能な `device_token`（256bit）を発行し、HttpOnly・1年の Cookie に保存（DBにはハッシュのみ）。端末には会員IDも保存し、次回からアプリを開く／QRを読むだけで自動ログイン。
- **機種変更・別端末**：ログイン画面で「会員ID＋生年月日」を入力すると同じIDに連携（IDだけでは他人がなりすませるため生年月日で本人確認）。セラピストは顧客詳細から「再連携用QR」を発行することも可能。
- セラピストは顧客詳細で連携端末一覧の確認・解除ができる。

---

## 2. 画面一覧と画面遷移

### 2.1 画面一覧

| ID | パス | 画面名 | ロール | 主な機能 |
|---|---|---|---|---|
| C-01 | `/login` | ログイン | 共通 | セラピスト：ID/PW。参加者：「QRを読んでください」案内＋会員ID＋生年月日で再連携 |
| C-02 | `/q/e/:token`, `/q/i/:code` | QRエントリー | 参加者 | 会場QR/個人招待QRの入口。初回登録→ID発行、2回目以降は自動ログイン（＋チェックイン） |
| **T-01** | `/t` | ダッシュボード | セラピスト | 本日のイベント、要注意参加者、未承認AI提案、最近の実施状況 |
| T-02 | `/t/events` | イベント一覧 | セラピスト | 集団/パーソナルの絞込、カレンダー/リスト切替、新規作成 |
| T-03 | `/t/events/new`, `/t/events/:id/edit` | イベント作成・編集 | セラピスト | 種別、日時、会場、定員、説明 |
| **T-04** | `/t/events/:id` | イベント詳細 | セラピスト | タブ：参加者 / **リスク別グループ** / 姿勢Before-After / 復習配信 |
| T-05 | `/t/events/:id/checkin` | 受付（キオスク）画面 | セラピスト | 会場掲示用の大きなチェックインQR＋到着者リアルタイム表示＋ワンタップ出欠 |
| T-06 | `/t/members` | 顧客一覧 | セラピスト | 検索、リスクタグ絞込、最終来所日 |
| **T-07** | `/t/members/:id` | 顧客詳細（**統合タイムライン**） | セラピスト | プロフィール・リスクタグ・時系列タイムライン・クイックアクション |
| T-08 | `/t/members/:id/intake` | 問診入力 | セラピスト | 既往歴・痛み部位（人体図）・血圧等 |
| **T-09** | `/t/members/:id/karte/new` | 音声カルテ記録 | セラピスト | 音声入力→Gemini整形→SOAP編集→禁忌判定→保存 |
| **T-10** | `/t/members/:id/posture/new` | 姿勢撮影・分析 | セラピスト | 正面/側面撮影（ガイド枠）、Before/After指定、AI分析 |
| **T-11** | `/t/posture-reports/:id` | Before/After比較レポート | セラピスト | 並列表示＋ガイドライン、AI解説、参加者へ共有 |
| T-12 | `/t/members/:id/prescriptions/new` | 自主トレ処方 | セラピスト | AI提案→編集→承認、エクササイズライブラリから追加 |
| T-13 | `/t/exercises` | エクササイズライブラリ | セラピスト | 種目の登録（説明・注意・動画URL・対象リスク） |
| P-01 | `/print/prescriptions/:id` | **A4印刷用チェックリスト** | 共通 | 大文字・イラスト枠・動画QR・31日チェック欄 |
| **M-01** | `/m` | ホーム（今日の自主トレ） | 参加者 | 今日のチェックリスト、大きな完了ボタン、次回イベント |
| M-02 | `/m/events` | イベント予約 | 参加者 | 予約・キャンセル、予約済み一覧 |
| M-03 | `/q/e/:token`（C-02と共通） | チェックイン | 参加者 | 会場QR読取→（連携済みなら）ワンタップ受付完了 |
| M-04 | `/m/exercises/:prescriptionId` | 自主トレ詳細 | 参加者 | 各種目の手順・動画、痛みスコア入力、印刷ボタン |
| **M-05** | `/m/community` | 仲間（フィード＆チャット） | 参加者 | Duolingo風応援フィード（タップでスタンプ選択）＋ 同じ体操の会のグループチャット |
| M-06 | `/m/posture` | 姿勢レポート | 参加者 | 共有されたBefore/After比較とコメント |
| M-07 | `/m/me` | マイページ | 参加者 | 文字サイズ切替（標準/大/特大）、ニックネーム、ログアウト |

### 2.2 画面遷移図（セラピスト）

```mermaid
flowchart TD
  L["C-01 ログイン"] --> T01["T-01 ダッシュボード"]
  T01 --> T02["T-02 イベント一覧"]
  T02 --> T03["T-03 作成・編集"]
  T02 --> T04["T-04 イベント詳細"]
  T01 -- "本日のイベント" --> T04
  T04 --> T05["T-05 受付キオスク(QR)"]
  T04 -- "リスク別グループ タブ" --> T04
  T04 -- "参加者タップ" --> T07
  T04 -- "復習メニュー一括配信" --> T12
  T04 -- "Before/After撮影" --> T10
  T01 --> T06["T-06 顧客一覧"]
  T06 --> T07["T-07 顧客詳細・統合タイムライン"]
  T07 --> T08["T-08 問診"]
  T07 --> T09["T-09 音声カルテ"]
  T07 --> T10["T-10 姿勢撮影・分析"]
  T10 --> T11["T-11 Before/After比較レポート"]
  T07 --> T12["T-12 自主トレ処方"]
  T12 --> P01["P-01 A4印刷シート"]
  T01 --> T13["T-13 エクササイズライブラリ"]
```

### 2.3 画面遷移図（参加者）

```mermaid
flowchart TD
  INV["C-02 QRエントリー（初回はID発行）"] --> M01["M-01 ホーム（今日の自主トレ）"]
  M01 -- "下部タブ" --> M02["M-02 イベント予約"]
  M01 -- "下部タブ" --> M05["M-05 仲間のタイムライン"]
  M01 -- "下部タブ" --> M06["M-06 姿勢レポート"]
  M01 -- "下部タブ" --> M07["M-07 マイページ"]
  M01 --> M04["M-04 自主トレ詳細"]
  M04 --> P01["P-01 A4印刷シート"]
  QR["会場の掲示QRをスマホで読取"] --> M03["M-03 チェックイン完了"]
  M03 --> M01
  M01 -- "完了ボタン" --> M05
```

---

## 3. 機能仕様

### 3.1 イベント管理（軸）
- 種別：`group`（集団体操）/ `personal`（パーソナル）。パーソナルは定員1・対象顧客を指定。
- 定員管理：予約数 ≥ 定員でキャンセル待ち（`waitlisted`）。キャンセル発生時に繰上げ。
- **QRチェックイン**：イベントごとにランダムな `checkin_token`（推測不能・当日のみ有効）。
  - 方式A：受付キオスク(T-05)にQR掲示 → 参加者がスマホで読取 → `/q/e/:token` で（初回は登録→ID発行のうえ）ワンタップ受付。
  - 方式B：セラピストが参加者リストで「出席」ボタンをワンタップ（スマホ非所持の方向け）。
  - 予約なし当日参加者はその場で予約＋出席を同時登録。
- **復習メニュー一括配信**：イベントに「本日の復習メニュー」（処方テンプレート）を紐づけ、出席者全員に `prescriptions`（`source = event_broadcast`）を一括作成。禁忌タグを持つ参加者には該当種目を自動で代替種目へ置換し、セラピストが確認してから配信。

### 3.2 リスク・症状別グループ分け（追加機能①）
- 入力：最新の問診、直近のカルテ（禁忌判定）、姿勢分析結果。
- Geminiが参加者ごとにリスクタグ候補を出力（`tag_code`, `reason`, `confidence`）→ セラピストが承認/却下（`status`）。手動付与も可。
- 標準リスクタグ（`risk_tag_definitions` のシード）：

| code | ラベル | アイコン | 避ける動き（例） | 代替案（例） |
|---|---|---|---|---|
| `knee` | 膝痛注意 | 🦵 | 深いスクワット、正座、ジャンプ | 椅子に浅く座った膝伸ばし、浅いスクワット |
| `lumbar_kyphosis` | 腰痛・円背傾向 | 🧍 | 体幹の強い前屈・捻り、うつ伏せ反らし | 座位での骨盤前後傾、胸を開くストレッチ |
| `bp_dizziness` | 高血圧・めまい注意 | ❤️ | 息こらえ、頭を下げる姿勢、急な起立 | 呼吸を止めない、座位中心、ゆっくり立ち上がる |
| `balance` | バランス低下 | ⚖️ | 片脚立ち（支持なし）、目を閉じる動作 | 椅子や壁に手を添える、座位バリエーション |
| `shoulder` | 肩痛注意 | 💪 | 痛みのある範囲での挙上 | 痛みのない範囲、テーブルスライド |
| `osteoporosis` | 骨粗鬆症注意 | 🦴 | 強い前屈・捻り、衝撃のある動き | 背筋伸ばし、かかと上げ（支持あり） |

- イベント詳細「リスク別グループ」タブ：出席（予約）者をタグごとに自動グルーピング（複数タグの人は複数グループに表示、タグ無しは「特記なし」）。
  各グループの先頭に **「やってはいけない動き」と「代替案」** を高コントラストのハイライトカードで表示。当日のメニュー種目と禁忌が衝突する場合は赤枠で警告。

### 3.3 姿勢分析 ＆ Before/After比較レポート（Alignment 統合）
- 撮影：`getUserMedia` のライブカメラプレビューにポーズ別ガイド枠（正面：中心軸・肩・骨盤 / 側面：重心線・耳孔・肩 / 背面：脊柱・肩甲骨 / スクワット：深度目標）を重ねて撮影。前面・背面カメラ切替対応。非対応時はファイルアップロードにフォールバック。クライアントで長辺1600pxにリサイズ・JPEG圧縮後、R2へ保存。
- 単発分析：正面・側面画像＋問診データ → Gemini（マルチモーダル）→ JSON（`head_forward`, `shoulder_tilt`, `pelvic_tilt`, `kyphosis` などのスコア、所見、リスクタグ候補）。
- 比較レポート：同一イベント（または任意の2回）の Before/After を左右並列表示。
  - オーバーレイ：重心線（耳垂–肩峰–大転子–外果の垂直線）、肩・骨盤の水平線。表示ON/OFF、Before/Afterスライダー比較。
  - Geminiが変化の解説（参加者向けのやさしい言葉／セラピスト向け専門的所見の2種）を生成。
  - 「参加者に共有」でM-06に表示（`shared_at` を記録）。

### 3.4 音声カルテ ＆ ROM/MMT検査表 ＆ 統合タイムライン（VoiceKarte 統合）
- 音声入力：Web Speech API（`ja-JP`, 連続認識、無音停止時の自動再起動）でリアルタイム文字起こし。
- **ROM / MMT 構造化グリッド**：肩・肘・前腕・股・膝・足関節などの左右ROM/MMTを参考可動域付きで一覧入力。参考値の80%未満（ROM）・3未満（MMT）を赤、3〜4を黄でハイライト。漢数字/かな数字の正規化と音声コマンド（「次」「戻る」「クリア」）に対応。保存時は `karte_records.measurements` に構造化データとして保存。
- 整形：文字起こし → Gemini → SOAP（S/O/A/P）＋計測値（ROM/MMT/疼痛NRS）＋**禁忌エクササイズ判定**（禁忌種目・理由・推奨リスクタグ）。セラピストが編集・承認して保存。
- 統合タイムライン（T-07）：以下を `occurred_at` 降順で1本に統合表示。フィルターチップで種類別に絞込可。

| 種類 | アイコン | 表示内容 |
|---|---|---|
| 集団体操参加 | 👥 | イベント名、出欠、当日の注意タグ |
| パーソナル評価（カルテ） | 📝 | SOAP要約、禁忌、計測値 |
| 姿勢レポート | 📸 | サムネイル（Before/After）、AIコメント要約 |
| 自主トレ処方 | 📋 | 処方名、種目数 |
| 自主トレ実施状況 | ✅ | 週ごとの実施率（ミニカレンダー）、痛みスコア推移 |

- 先頭に「前回の指導内容」サマリーカード（直近カルテのA/Pと直近処方）を固定表示。

### 3.5 自主トレ・体調記録・定期評価・仲間の拍手（Cheer 統合）
- 処方：エクササイズ×（回数・セット・保持秒・頻度）。AI提案（評価結果＋リスクタグから）→ 承認で確定。
- 参加者ホーム：今日のチェックリスト。各種目に大きなチェックボタン（64px）、全完了で「今日の自主トレ完了！」ボタン → `exercise_logs` 保存＋ `feed_posts` 自動投稿。
- **日次コンディション記録（`daily_condition_logs`）**：体調5段階、天気、疲労度（0〜10）、痛み（0〜10）、歩数、ひとことメモを参加者画面から記録し、直近推移をシンプルに表示。
- **定期評価・体力測定（`periodic_evaluations`）**：CS-30（30秒椅子立ち上がり）、握力（左右）、片脚立位（左右）、TUG、所見、次回目標をセラピストが顧客詳細から記録・履歴比較。
- **A4印刷シート（P-01）**：
  - ヘッダー：氏名・処方日・担当セラピスト。
  - 各種目：イラスト枠（画像 or 空枠）、手順（大きな文字 18pt）、回数、注意点、**動画閲覧用QRコード**。
  - 下部：31日分のチェック欄（○を書き込める大きなマス）。
  - `@media print`：A4縦、余白10mm、ナビ・背景非表示、改ページ制御（`break-inside: avoid`）。
- **仲間のフィード ＆ 体操グループチャット（M-05）**：
  - **フィード範囲**：同じイベント（`attended` / `reserved`）の仲間だけでなく「みんなの頑張り（直近90日）」も閲覧でき、他人でも気軽に応援・関わりやすい構造（「みんな」／「同じ教室」で切替可）。
  - **Duolingo風シンプル表示**：アバター（頭文字）＋ニックネーム＋相対時間、吹き出しカード（実施した自主トレ名・連続日数）。**健康情報は表示しない**。
  - **タップで開くスタンプ選択**：通常時は1つの「応援する」ボタン（合計数表示）と応援者名（例：「👏 いっちゃん・かずこ 他」）のみを表示し、画面に絵文字が溢れないようにする。応援ボタンをタップした時にスタンプ選択モーダル（👏拍手 / 💪ナイス / 🌸すてき / 🔥継続中）を表示して送信・解除する。
  - **体操グループチャット**：自分が参加・予約している集団体操（`group`）イベントごとにグループチャットルームを提供。テキストメッセージの投稿・削除、シニア向けワンタップ定型文（「お疲れさまでした！」等）で積極的なやり取りができる。
  - 受け取った応援はホームにバッジ表示（「3人から拍手が届きました」）。

---

## 4. D1 データベース設計

### 4.1 ER図

```mermaid
erDiagram
  users ||--o| member_profiles : "has"
  users ||--o{ member_devices : "links"
  users ||--o{ events : "therapist hosts"
  events ||--o{ event_participants : "has"
  users ||--o{ event_participants : "joins"
  users ||--o{ intake_forms : "answers"
  users ||--o{ member_risk_tags : "tagged"
  risk_tag_definitions ||--o{ member_risk_tags : "defines"
  users ||--o{ posture_assessments : "photographed"
  events ||--o{ posture_assessments : "during"
  posture_assessments ||--o{ posture_reports : "before/after"
  users ||--o{ karte_records : "recorded"
  exercises ||--o{ prescription_items : "used"
  prescriptions ||--o{ prescription_items : "contains"
  users ||--o{ prescriptions : "prescribed"
  events ||--o{ prescriptions : "broadcast"
  prescriptions ||--o{ exercise_logs : "logged"
  exercise_logs ||--o| feed_posts : "announced"
  feed_posts ||--o{ cheers : "receives"
  users ||--o{ media_objects : "owns"
```

### 4.2 テーブル定義

IDはすべて `TEXT`（`crypto.randomUUID()`）、日時は ISO8601 UTC の `TEXT`。JSONは `TEXT`（`json_valid` CHECK）。

**users** — ログインユーザー（セラピスト・参加者）
| カラム | 型 | 制約 | 説明 |
|---|---|---|---|
| id | TEXT | PK | |
| role | TEXT | NOT NULL CHECK(role IN ('therapist','member')) | |
| login_id | TEXT | UNIQUE NOT NULL | |
| password_hash | TEXT | | PBKDF2（salt込み） |
| member_code | TEXT | UNIQUE | 参加者の会員ID（`WL-4827`）。初回QR時に発行 |
| invite_code | TEXT | UNIQUE | 個人招待/再連携QR用コード（使い捨て・7日有効） |
| invite_expires_at | TEXT | | |
| name | TEXT | NOT NULL | 氏名 |
| name_kana | TEXT | | |
| nickname | TEXT | | コミュニティ表示名 |
| font_scale | TEXT | DEFAULT 'large' | 'normal'/'large'/'xlarge' |
| birth_date | TEXT | | 参加者の生年月日（再連携時の本人確認） |
| created_at / updated_at | TEXT | NOT NULL | |

**member_profiles** — 参加者の基本情報
| カラム | 型 | 説明 |
|---|---|---|
| user_id | TEXT PK FK→users | |
| therapist_id | TEXT FK→users | 担当セラピスト |
| gender | TEXT | |
| phone | TEXT | |
| emergency_contact | TEXT | |
| notes | TEXT | セラピスト用メモ |

**intake_forms** — 事前問診
| カラム | 型 | 説明 |
|---|---|---|
| id | TEXT PK | |
| member_id | TEXT FK→users | |
| medical_history | TEXT(JSON) | 既往歴（高血圧・骨粗鬆症・手術歴など） |
| pain_areas | TEXT(JSON) | `[{area:'knee_r', nrs:5}]` |
| symptoms | TEXT | 自由記述 |
| bp_systolic / bp_diastolic | INTEGER | 血圧 |
| fall_history | INTEGER | 過去1年の転倒回数 |
| created_at | TEXT | |

**risk_tag_definitions** — リスクタグマスタ
| カラム | 型 | 説明 |
|---|---|---|
| code | TEXT PK | `knee` など |
| label | TEXT | 膝痛注意 |
| icon | TEXT | 絵文字 |
| color | TEXT | Tailwind色名 |
| avoid_moves | TEXT(JSON) | やってはいけない動き |
| alternatives | TEXT(JSON) | 代替案 |
| sort_order | INTEGER | |

**member_risk_tags** — 参加者へのタグ付与
| カラム | 型 | 説明 |
|---|---|---|
| id | TEXT PK | |
| member_id | TEXT FK→users | |
| tag_code | TEXT FK→risk_tag_definitions | |
| source | TEXT | 'ai' / 'manual' |
| source_ref | TEXT | 根拠（intake/karte/posture のID） |
| reason | TEXT | AIの根拠説明 |
| confidence | REAL | 0〜1 |
| status | TEXT | 'suggested' / 'approved' / 'rejected' |
| created_at / reviewed_at | TEXT | |
| | | UNIQUE(member_id, tag_code, status) |

**events** — イベント
| カラム | 型 | 説明 |
|---|---|---|
| id | TEXT PK | |
| therapist_id | TEXT FK→users | |
| type | TEXT | 'group' / 'personal' |
| title | TEXT | |
| description | TEXT | |
| venue | TEXT | |
| start_at / end_at | TEXT | |
| capacity | INTEGER | |
| status | TEXT | 'scheduled' / 'ongoing' / 'completed' / 'cancelled' |
| checkin_token | TEXT UNIQUE | QR用トークン |
| review_prescription_id | TEXT FK→prescriptions | 復習メニューのテンプレート |
| created_at / updated_at | TEXT | |

**event_participants** — 予約・出欠
| カラム | 型 | 説明 |
|---|---|---|
| event_id | TEXT FK→events | PK(event_id, member_id) |
| member_id | TEXT FK→users | |
| status | TEXT | 'reserved' / 'waitlisted' / 'cancelled' / 'attended' / 'absent' |
| reserved_at | TEXT | |
| checked_in_at | TEXT | |
| checkin_method | TEXT | 'qr' / 'manual' |

**posture_assessments** — 姿勢撮影・分析
| カラム | 型 | 説明 |
|---|---|---|
| id | TEXT PK | |
| member_id | TEXT FK→users | |
| event_id | TEXT FK→events NULL | |
| phase | TEXT | 'before' / 'after' / 'single' |
| front_image_key / side_image_key | TEXT | R2キー |
| analysis | TEXT(JSON) | AI分析（スコア・所見・タグ候補） |
| landmarks | TEXT(JSON) | ガイドライン座標（任意・手動調整可） |
| created_by | TEXT FK→users | |
| created_at | TEXT | |

**posture_reports** — Before/After比較レポート
| カラム | 型 | 説明 |
|---|---|---|
| id | TEXT PK | |
| member_id | TEXT FK→users | |
| event_id | TEXT FK→events NULL | |
| before_id / after_id | TEXT FK→posture_assessments | |
| comment_member | TEXT | 参加者向けやさしい解説 |
| comment_therapist | TEXT | 専門的所見 |
| metrics_diff | TEXT(JSON) | 指標の変化 |
| shared_at | TEXT NULL | 共有日時 |
| created_at | TEXT | |

**karte_records** — カルテ（音声カルテ）
| カラム | 型 | 説明 |
|---|---|---|
| id | TEXT PK | |
| member_id | TEXT FK→users | |
| therapist_id | TEXT FK→users | |
| event_id | TEXT FK→events NULL | |
| transcript | TEXT | 音声文字起こし原文 |
| audio_key | TEXT NULL | R2キー（保存は任意） |
| soap_s / soap_o / soap_a / soap_p | TEXT | |
| measurements | TEXT(JSON) | ROM/MMT/NRS |
| contraindications | TEXT(JSON) | `[{exercise_id?, name, reason}]` |
| ai_generated | INTEGER | 0/1 |
| created_at / updated_at | TEXT | |

**exercises** — エクササイズライブラリ
| カラム | 型 | 説明 |
|---|---|---|
| id | TEXT PK | |
| name | TEXT | |
| description | TEXT | |
| steps | TEXT(JSON) | 手順の配列 |
| cautions | TEXT | |
| illustration_key | TEXT NULL | R2キー |
| video_url | TEXT NULL | QRに埋め込むURL |
| posture | TEXT | 'standing' / 'sitting' / 'lying' |
| contraindicated_tags | TEXT(JSON) | 禁忌リスクタグ |
| alternative_exercise_id | TEXT NULL | 禁忌時の代替 |
| default_reps / default_sets / default_hold_sec | INTEGER | |

**prescriptions** — 自主トレ処方
| カラム | 型 | 説明 |
|---|---|---|
| id | TEXT PK | |
| member_id | TEXT FK→users NULL | NULL=イベント用テンプレート |
| therapist_id | TEXT FK→users | |
| event_id | TEXT FK→events NULL | |
| title | TEXT | |
| note | TEXT | |
| source | TEXT | 'manual' / 'ai' / 'event_broadcast' / 'template' |
| status | TEXT | 'draft' / 'active' / 'archived' |
| start_date / end_date | TEXT | |
| created_at | TEXT | |

**prescription_items** — 処方の種目
| カラム | 型 | 説明 |
|---|---|---|
| id | TEXT PK | |
| prescription_id | TEXT FK→prescriptions | |
| exercise_id | TEXT FK→exercises | |
| reps / sets / hold_sec | INTEGER | |
| frequency | TEXT | 例：毎日 / 週3回 |
| note | TEXT | |
| sort_order | INTEGER | |

**exercise_logs** — 自主トレ実施記録
| カラム | 型 | 説明 |
|---|---|---|
| id | TEXT PK | |
| member_id | TEXT FK→users | |
| prescription_id | TEXT FK→prescriptions | |
| log_date | TEXT | YYYY-MM-DD（JST） |
| completed_item_ids | TEXT(JSON) | |
| is_completed | INTEGER | 全種目完了=1 |
| pain_nrs | INTEGER NULL | 0〜10 |
| comment | TEXT | |
| created_at | TEXT | UNIQUE(member_id, prescription_id, log_date) |

**feed_posts** — 仲間タイムライン投稿
| カラム | 型 | 説明 |
|---|---|---|
| id | TEXT PK | |
| member_id | TEXT FK→users | |
| exercise_log_id | TEXT FK→exercise_logs | |
| message | TEXT | 例：「ひざ伸ばし体操を完了しました」 |
| streak_days | INTEGER | 連続日数 |
| created_at | TEXT | |

**cheers** — 拍手・応援スタンプ
| カラム | 型 | 説明 |
|---|---|---|
| id | TEXT PK | |
| post_id | TEXT FK→feed_posts | |
| from_member_id | TEXT FK→users | |
| stamp | TEXT | 'clap' / 'muscle' / 'flower' / 'fire' |
| created_at | TEXT | UNIQUE(post_id, from_member_id, stamp) |

**event_chat_messages** — 体操グループチャットメッセージ
| カラム | 型 | 説明 |
|---|---|---|
| id | TEXT PK | |
| event_id | TEXT FK→events | 集団体操イベントID |
| sender_id | TEXT FK→users | 投稿者（参加者またはセラピスト） |
| message | TEXT | メッセージ本文（最大400文字） |
| created_at | TEXT | |

**member_devices** — 参加者の連携端末
| カラム | 型 | 説明 |
|---|---|---|
| id | TEXT PK | |
| member_id | TEXT FK→users | |
| token_hash | TEXT UNIQUE | device_token の SHA-256 |
| label | TEXT | User-Agent から推定（例：iPhone Safari） |
| created_at / last_used_at | TEXT | |
| revoked_at | TEXT NULL | 解除日時 |

**media_objects** — R2オブジェクト管理
| カラム | 型 | 説明 |
|---|---|---|
| key | TEXT PK | R2キー（`posture/{member}/{uuid}.jpg` 等） |
| owner_member_id | TEXT FK→users | アクセス権判定用 |
| kind | TEXT | 'posture' / 'audio' / 'illustration' |
| mime / size | TEXT / INTEGER | |
| created_at | TEXT | |

**ai_jobs** — AI呼び出しログ（監査用、個人情報本文は保存しない）
| id, kind('posture'|'compare'|'karte'|'risk'|'prescription'), member_id, model, status, latency_ms, error, created_at |

**主要インデックス**：`events(start_at)`, `event_participants(member_id, status)`, `member_risk_tags(member_id, status)`, `karte_records(member_id, created_at)`, `posture_assessments(member_id, created_at)`, `exercise_logs(member_id, log_date)`, `feed_posts(created_at)`。

**統合タイムライン**は専用テーブルを持たず、API側で `UNION ALL`（event_participants / karte_records / posture_reports / prescriptions / 週次集計 exercise_logs）を `occurred_at` で並べ替えて返す。

### 4.3 シードデータ（デモ）
- セラピスト1名：`therapist` / `demo1234`（小塚 先生）
- 参加者5名：膝痛・円背・高血圧・バランス低下・特記なしの典型ケース、各会員ID（WL-0001〜0005）・招待QR付き
- イベント1件：「いきいき健康体操教室」（本日 10:00、定員20、5名予約、うち3名出席済み）
- エクササイズ8種、処方・実施ログ・応援投稿・カルテのサンプル（タイムライン確認用）

---

## 5. API エンドポイント一覧

ベース：`/api`。認証は Cookie セッション。🩺=セラピストのみ、👤=参加者のみ、🔓=未認証可、無印=両方（権限内）。

### 5.1 認証
| メソッド | パス | 権限 | 説明 |
|---|---|---|---|
| POST | `/auth/login` | 🔓 | ID/PWログイン |
| GET | `/auth/qr/event/:token` | 🔓 | 会場QRの解決（イベント情報＋端末が連携済みか） |
| GET | `/auth/qr/invite/:code` | 🔓 | 招待QRの解決（対象者名の確認） |
| POST | `/auth/qr/register` | 🔓 | 初回登録（会場QR経由）→ 会員ID発行＋端末連携 |
| POST | `/auth/qr/link` | 🔓 | 招待QRで端末連携 |
| POST | `/auth/device` | 🔓 | 端末Cookieで自動ログイン |
| POST | `/auth/relink` | 🔓 | 会員ID＋生年月日で別端末を連携 |
| POST | `/auth/logout` | | |
| GET | `/auth/me` | | ログイン中ユーザー |
| PATCH | `/me` | | ニックネーム・文字サイズ更新 |

### 5.2 イベント
| メソッド | パス | 権限 | 説明 |
|---|---|---|---|
| GET | `/events?from&to&type` | | 一覧（参加者は公開イベント＋予約状況） |
| POST | `/events` | 🩺 | 作成 |
| GET | `/events/:id` | | 詳細（参加者数・自分の予約状況） |
| PATCH | `/events/:id` | 🩺 | 更新 |
| DELETE | `/events/:id` | 🩺 | 中止（status=cancelled） |
| GET | `/events/:id/participants` | 🩺 | 参加者一覧（リスクタグ付き） |
| POST | `/events/:id/participants` | 🩺 | 参加者追加（当日飛込み含む） |
| PATCH | `/events/:id/participants/:memberId` | 🩺 | 出欠のワンタップ更新 |
| POST | `/events/:id/reserve` | 👤 | 予約（定員超はキャンセル待ち） |
| DELETE | `/events/:id/reserve` | 👤 | キャンセル |
| GET | `/events/:id/checkin-qr` | 🩺 | チェックインURL/トークン（再発行可：POST） |
| POST | `/checkin/:token` | 👤 | QRチェックイン（連携済み端末） |
| GET | `/events/:id/risk-groups` | 🩺 | リスク別グルーピング＋注意点＋メニューとの禁忌衝突 |
| PUT | `/events/:id/review-menu` | 🩺 | 復習メニュー（テンプレート）設定 |
| POST | `/events/:id/broadcast/preview` | 🩺 | 一括配信プレビュー（禁忌置換結果） |
| POST | `/events/:id/broadcast` | 🩺 | 出席者全員へ処方を一括作成 |

### 5.3 顧客・問診・リスクタグ
| メソッド | パス | 権限 | 説明 |
|---|---|---|---|
| GET | `/members?q&tag` | 🩺 | 顧客一覧 |
| POST | `/members` | 🩺 | 顧客登録（会員ID・招待QR発行） |
| POST | `/members/:id/invite` | 🩺 | 再連携用QRの発行 |
| GET / DELETE | `/members/:id/devices[/:deviceId]` | 🩺 | 連携端末の一覧・解除 |
| GET | `/members/:id` | 🩺 | 詳細（プロフィール・タグ・前回サマリー） |
| PATCH | `/members/:id` | 🩺 | 更新 |
| GET | `/members/:id/timeline?types&cursor` | 🩺 | **統合タイムライン** |
| GET/POST | `/members/:id/intake` | 🩺 | 問診の取得・登録 |
| GET | `/members/:id/risk-tags` | 🩺 | タグ一覧（提案含む） |
| POST | `/members/:id/risk-tags/analyze` | 🩺 | AIでタグ候補を生成 |
| POST | `/members/:id/risk-tags` | 🩺 | 手動付与 |
| PATCH | `/risk-tags/:tagId` | 🩺 | 承認/却下 |
| GET | `/risk-tag-definitions` | 🩺 | マスタ |

### 5.4 姿勢分析・比較レポート
| メソッド | パス | 権限 | 説明 |
|---|---|---|---|
| POST | `/media/upload` | 🩺 | 画像/音声アップロード（multipart, 10MB上限）→ R2キー |
| GET | `/media/:key` | | 権限チェック後にR2から配信 |
| POST | `/members/:id/postures` | 🩺 | 撮影登録（phase, event_id, 画像キー） |
| POST | `/postures/:id/analyze` | 🩺 | Gemini姿勢分析 |
| GET | `/members/:id/postures` | 🩺 | 履歴 |
| POST | `/posture-reports` | 🩺 | Before/After比較レポート生成（Gemini） |
| GET | `/posture-reports/:id` | | 取得（参加者は共有済み・本人のみ） |
| POST | `/posture-reports/:id/share` | 🩺 | 参加者へ共有 |
| GET | `/me/posture-reports` | 👤 | 自分の共有レポート一覧 |

### 5.5 音声カルテ
| メソッド | パス | 権限 | 説明 |
|---|---|---|---|
| POST | `/karte/structure` | 🩺 | 文字起こし→SOAP・計測値・禁忌判定（保存しない） |
| POST | `/karte/transcribe` | 🩺 | 音声ファイル（R2キー）→文字起こし（Web Speech非対応時） |
| POST | `/members/:id/karte` | 🩺 | カルテ保存 |
| GET | `/karte/:id` / PATCH `/karte/:id` | 🩺 | 取得・編集 |

### 5.6 自主トレ・処方
| メソッド | パス | 権限 | 説明 |
|---|---|---|---|
| GET/POST | `/exercises` | 🩺 | ライブラリ一覧・登録 |
| PATCH | `/exercises/:id` | 🩺 | 更新 |
| POST | `/members/:id/prescriptions/suggest` | 🩺 | AI自主トレ提案（下書き返却） |
| POST | `/members/:id/prescriptions` | 🩺 | 処方作成 |
| GET | `/prescriptions/:id` | | 詳細（印刷シートも使用） |
| PATCH | `/prescriptions/:id` | 🩺 | 更新・アーカイブ |
| GET | `/me/today` | 👤 | 今日のチェックリスト（有効処方＋本日の記録） |
| PUT | `/me/logs/:prescriptionId/:date` | 👤 | 実施記録（チェック・痛み・完了→feed自動投稿） |
| GET | `/me/logs?from&to` | 👤 | 実施カレンダー |

### 5.7 コミュニティ（拍手）
| メソッド | パス | 権限 | 説明 |
|---|---|---|---|
| GET | `/feed?cursor` | 👤 | 同じイベント仲間の投稿（スタンプ集計・自分の押下状態） |
| POST | `/feed/:postId/cheers` | 👤 | スタンプ送信 `{stamp}` |
| DELETE | `/feed/:postId/cheers/:stamp` | 👤 | 取り消し |
| GET | `/me/cheers/unread` | 👤 | 未読の応援数 |

### 5.8 ダッシュボード
| メソッド | パス | 権限 | 説明 |
|---|---|---|---|
| GET | `/dashboard` | 🩺 | 本日のイベント、要承認AI提案、実施率の低い参加者、最近の痛み増悪 |

---

## 6. Gemini 連携仕様

| 用途 | 入力 | 出力（`responseSchema` でJSON強制） |
|---|---|---|
| 姿勢分析 | 正面・側面画像（inlineData）＋問診要約 | `{scores:{head_forward,shoulder_tilt,pelvic_tilt,kyphosis,knee_alignment}, findings[], risk_tags[{code,reason,confidence}]}` |
| Before/After比較 | 4枚の画像＋各分析結果 | `{comment_member, comment_therapist, improvements[], metrics_diff}` |
| 音声カルテ構造化 | 文字起こし＋リスクタグ＋エクササイズ名一覧 | `{soap:{s,o,a,p}, measurements[], contraindications[{name,exercise_id?,reason}], suggested_tags[]}` |
| リスクタグ抽出 | 問診＋直近カルテ＋姿勢分析 | `{tags[{code,reason,confidence}]}` |
| 自主トレ提案 | 評価結果＋タグ＋ライブラリ（禁忌除外済み） | `{title, items[{exercise_id,reps,sets,hold_sec,frequency,note}], rationale}` |

- サーバー側で Zod 検証し、ライブラリに存在しない `exercise_id` や禁忌タグに該当する種目は除外する（安全側フィルタ）。
- `GEMINI_API_KEY` 未設定時は `services/ai/mock.ts` の決定的モック応答を返す。
- タイムアウト30秒、失敗時はUIに再試行ボタン。

---

## 7. ディレクトリ構成（予定）

```
wellnesslink/
├── AGENTS.md / SPECIFICATION.md / README.md
├── wrangler.toml                # D1・R2バインディング, pages_build_output_dir = "dist"
├── migrations/0001_init.sql
├── seed/seed.sql
├── functions/api/[[route]].ts   # Hono エントリ
├── functions/api/_lib/          # auth, db, r2, gemini, routes/*
├── shared/                      # Zodスキーマ・型・リスクタグ定義
└── src/                         # React SPA
    ├── pages/therapist/*  pages/member/*  pages/print/*
    ├── components/ (ui, timeline, posture, voice, risk)
    └── lib/ (api client, speech, camera, image resize)
```

## 8. 非機能要件
- モバイルファースト（360px〜）、セラピスト画面はタブレット（768px〜）で2カラム。
- 参加者画面は文字サイズ3段階切替（ルート `font-size` 変更）。
- PWA（manifest＋ホーム画面追加）。オフラインは対象外（v1）。
- 初回表示 LCP 2.5秒以内（モバイル4G想定）を目標。

## 9. 領収書発行・料金・パーソナル予定表示制御（v0.3 追加）

### 9.1 カレンダーとパーソナル予定の表示制御
- アプリ内カレンダー（`EventCalendarView`）は D1 の `events` テーブルを表示する。
- **Google カレンダー連携**：従来どおり `type = 'group'`（集団体操）のみを Google カレンダーと双方向同期し、`type = 'personal'`（パーソナルトレーニング）は公開・共有カレンダーへ同期しない。
- **閲覧権限フィルタ（API レベル制御）**：
  - 管理者（`therapist`）：`group` / `personal` の両方を一覧・カレンダーで閲覧・追加・編集可能（画面上で「すべて / 集団体操 / パーソナル」のフィルタ切替）。
  - 顧客（`member`）：`group` イベントに加え、**自分が対象者（`event_participants` に含まれ `cancelled` 以外）の `personal` イベントのみ** を閲覧可能。他人のパーソナル予定は一覧API・詳細APIともに返却しない。

### 9.2 参加費・パーソナル時間単価
- `events.fee`（INTEGER, DEFAULT 0, 単位：円）：
  - 集団体操：作成・編集画面に参加費欄を設ける（0円は無料表示）。
  - パーソナルトレーニング：管理者設定画面の「パーソナル時間単価（円/時間）」（`app_settings.personal_hourly_rate`）と開始〜終了時間から自動計算（`Math.round(durationMinutes / 60 * hourlyRate)`）し、必要に応じて個別調整も可能。確定金額を `events.fee` に保存する。

### 9.3 領収書発行・A4縦 PDF ダウンロード
- テーブル：`app_settings`（時間単価・発行元情報）、`receipts`（領収書番号 `WL-YYYYMMDD-XXXX`・宛名・金額・但し書き・発行日時、`UNIQUE(event_id, member_id)`）。
- 発行元デフォルト：
  - 郵便番号：`790-0931`
  - 住所：`愛媛県松山市西石井1-9-27 グランジュール505号`
  - 発行者：`大塚和宏`（朱色の「大塚」丸印を電子印鑑として押印）
- ダウンロード条件：有料イベント（`fee > 0`）で出席済み（`attended`）、または終了済みパーソナル／管理者が発行済みの領収書を、顧客ページ（マイページ・イベントページ・パーソナルページ）および領収書専用画面（`/print/receipts/:eventId`）から A4 縦 PDF ファイルとして直接ダウンロードおよび印刷できる。

### 9.4 追加 API エンドポイント
| メソッド | パス | 権限 | 説明 |
|---|---|---|---|
| GET | `/settings` | 🩺 | 料金・領収書発行元設定の取得 |
| PATCH | `/settings` | 🩺 | パーソナル時間単価・発行元情報の更新 |
| GET | `/receipts` | | 領収書対象一覧（顧客は自分のみ、管理者は `memberId`/`eventId` 絞込可） |
| GET | `/receipts/:eventId` | | 領収書データの取得（未発行なら採番して保存） |
| POST | `/receipts/:eventId/issue` | 🩺 | 指定参加者の領収書を発行・許可 |

## 10. スコープ外（v1）
- オンライン決済（クレジットカード等）、複数セラピスト間の権限細分化、ネイティブアプリ。

