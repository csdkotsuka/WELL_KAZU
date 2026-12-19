# Googleカレンダー API 連携セットアップ手順

WELL_KAZU から新規イベント（集団体操）を追加・編集・中止した際に、指定の Google カレンダーへ自動で予定を同期するための設定手順です。

---

## 1. Google Cloud Console で API とサービスアカウントを作成

1. [Google Cloud Console](https://console.cloud.google.com/) を開きます（Google アカウントでログイン）。
2. 上部のプロジェクト選択から **「新しいプロジェクト」** を作成します（例：`well-kazu-calendar`）。
3. 左メニュー **「APIとサービス」→「ライブラリ」** を開き、**`Google Calendar API`** を検索して **「有効にする」** をクリックします。
4. 左メニュー **「IAMと管理」→「サービスアカウント」** を開き、**「+ サービスアカウントを作成」** をクリックします。
   - サービスアカウント名：`well-kazu-sync` など任意
   - そのまま **「完了」** をクリックします。
5. 作成したサービスアカウントの行をクリックし、**「キー」** タブ → **「鍵を追加」→「新しい鍵を作成」→「JSON」** を選択してダウンロードします。
6. ダウンロードした JSON ファイルを開き、以下の2つの値を控えます：
   - **`client_email`**（例：`well-kazu-sync@well-kazu-calendar.iam.gserviceaccount.com`）
   - **`private_key`**（`-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n`）

---

## 2. Google カレンダーにサービスアカウントを共有

1. [Google カレンダー](https://calendar.google.com/) を開きます。
2. 左側の「マイカレンダー」または「他のカレンダー」から、連携したいカレンダー（`いきいき体操` 等）の **「⋮」→「設定と共有」** を開きます。
3. **「特定のユーザーまたはグループと共有」** → **「+ ユーザーやグループを追加」** をクリックします。
4. 手順1で控えた **`client_email`** を貼り付け、権限を **「予定の変更」** にして「送信」します。
5. 同ページの「カレンダーの統合」欄にある **カレンダーID** を確認します：
   `c_98e7dfa2a2781397f4eca3de6e67f3566037a4ce0466ae362aef8c98cdaac9bc@group.calendar.google.com`

---

## 3. Cloudflare Workers / Pages に環境変数を設定

Cloudflare ダッシュボード（`https://dash.cloudflare.com/`）の **Workers & Pages → `well-kazu` → Settings → Variables and Secrets** で、以下の3つを **Secret**（または環境変数）として追加して保存します。

| 変数名 | 設定する値 |
|---|---|
| `GOOGLE_CALENDAR_ID` | `c_98e7dfa2a2781397f4eca3de6e67f3566037a4ce0466ae362aef8c98cdaac9bc@group.calendar.google.com` |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | JSONの `client_email` |
| `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` | JSONの `private_key`（`-----BEGIN PRIVATE KEY-----` から `-----END PRIVATE KEY-----` まで全部） |

---

## 4. 既存イベントの一括同期と動作確認

1. 設定後、WELL_KAZU の管理者画面 → **「イベント」→「カレンダー表示」** タブを開きます。
2. **「既存イベントを一括同期」** ボタンを押すと、登録済みの4件のイベントが Google カレンダーへ一括登録されます。
3. 以降、アプリからイベントを追加・編集・中止すると自動で Google カレンダーに反映されます。
