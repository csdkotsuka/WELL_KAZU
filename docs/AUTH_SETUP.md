# 認証・通知（LINE / Google / Resend）設定ガイド

WELL_KAZU の会員向けログイン（LINE / Google / メールアドレス＋パスワード）および通知（Resend メール / LINE 公式アカウント）を本番で有効化するための手順です。

※ 管理者（セラピスト）ログインは従来どおり ID＋パスワード / Passkey のままです。

---

## 1. 公開URL（コールバック基準）

本番：`https://well-kazu.inteve-cloud.com`  
ローカル：`http://localhost:5173`

```bash
npx wrangler secret put APP_BASE_URL
# 値: https://well-kazu.inteve-cloud.com
```

---

## 2. LINE ログイン ＋ LINE 公式アカウント（Messaging API）

> **重要**：同じ LINE Developers **プロバイダー** の下に「LINEログイン」と「Messaging API」の2チャネルを作成してください。同じプロバイダー配下にすることで `userId` が共通になり、ログイン済み会員へそのまま公式LINEで通知送信できます。

1. [LINE Developers コンソール](https://developers.line.biz/) にログイン
2. プロバイダー配下に **LINEログイン** チャネルを作成（Webアプリ）
3. コールバックURLを登録：
   - `https://well-kazu.inteve-cloud.com/api/auth/oauth/line/callback`
   - `http://localhost:5173/api/auth/oauth/line/callback`
4. 同じプロバイダー配下に **Messaging API** チャネル（＝LINE公式アカウント）を作成し、LINEログイン側の「リンクされたボット」に紐づけ
5. 以下のシークレットを登録：

```bash
npx wrangler secret put LINE_CHANNEL_ID
npx wrangler secret put LINE_CHANNEL_SECRET
npx wrangler secret put LINE_CHANNEL_ACCESS_TOKEN
npx wrangler secret put LINE_OFFICIAL_BASIC_ID   # 例: @123abcde（友だち追加リンク用）
```

---

## 3. Google ログイン（OAuth 2.0）

1. [Google Cloud Console](https://console.cloud.google.com/) で OAuth 同意画面を設定（外部 / スコープ：`openid`, `email`, `profile`）
2. 「認証情報 → OAuth クライアント ID」を作成（ウェブアプリケーション）
3. 承認済みリダイレクト URI を登録：
   - `https://well-kazu.inteve-cloud.com/api/auth/oauth/google/callback`
   - `http://localhost:5173/api/auth/oauth/google/callback`
4. 以下のシークレットを登録：

```bash
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
```

---

## 4. メール送信（Resend）

1. [Resend](https://resend.com/) でアカウントを作成
2. 送信元ドメインを登録して DNS 認証（テスト時は `onboarding@resend.dev` も可）
3. API キーを発行し、以下を登録：

```bash
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put MAIL_FROM   # 例: WELL_KAZU <noreply@inteve-cloud.com>
```

※ 未設定の環境ではモック送信となり、`notification_logs` テーブルに記録されます。

---

## 5. 本番 DB マイグレーション

```bash
npm run db:migrate:remote
```

※ 既存会員データは自動削除されません。本人が新方式でログインした後、管理者画面の会員詳細にある「削除」ボタンから古い会員データを削除できます。
