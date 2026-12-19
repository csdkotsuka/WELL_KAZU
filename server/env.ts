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
}

export interface SessionUser {
  id: string;
  role: Role;
}

export interface AppEnv {
  Bindings: Env;
  Variables: { user: SessionUser };
}
