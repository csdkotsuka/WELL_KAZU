import type { Role } from '../shared/types';

export interface Env {
  DB: D1Database;
  MEDIA?: R2Bucket;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  SESSION_SECRET?: string;
  GOOGLE_CALENDAR_ID?: string;
  GOOGLE_SERVICE_ACCOUNT_EMAIL?: string;
  GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?: string;
  APP_BASE_URL?: string;
  LINE_CHANNEL_ID?: string;
  LINE_CHANNEL_SECRET?: string;
  LINE_CHANNEL_ACCESS_TOKEN?: string;
  LINE_OFFICIAL_BASIC_ID?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  RESEND_API_KEY?: string;
  MAIL_FROM?: string;
}

export interface SessionUser {
  id: string;
  role: Role;
}

export interface AppEnv {
  Bindings: Env;
  Variables: { user: SessionUser };
}
