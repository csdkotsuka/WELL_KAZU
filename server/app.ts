import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { AppEnv } from './env';
import { authRoutes } from './routes/auth';
import { checkSheetRoutes } from './routes/checksheet';
import { dashboardRoutes } from './routes/dashboard';
import { eventRoutes } from './routes/events';
import { feedRoutes } from './routes/feed';
import { karteRoutes } from './routes/karte';
import { memberRoutes } from './routes/members';
import { notificationRoutes } from './routes/notifications';
import { oauthRoutes } from './routes/oauth';
import { passkeyRoutes } from './routes/passkey';
import { postureRoutes } from './routes/posture';
import { prescriptionRoutes } from './routes/prescriptions';
import { receiptRoutes } from './routes/receipts';
import { wellnessRoutes } from './routes/wellness';

export const app = new Hono<AppEnv>().basePath('/api');

app.use('*', async (c, next) => {
  await next();
  c.header('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  c.header('Pragma', 'no-cache');
  c.header('Expires', '0');
});

app.onError((err, c) => {
  if (err instanceof HTTPException) {
    return err.getResponse();
  }
  const msg = err instanceof Error ? err.message : 'サーバーエラーが発生しました';
  return c.json({ error: { code: 'internal_error', message: msg } }, 500);
});

app.get('/health', (c) => c.json({ data: { ok: true } }));

app.route('/', authRoutes);
app.route('/', oauthRoutes);
app.route('/', notificationRoutes);
app.route('/', passkeyRoutes);
app.route('/', dashboardRoutes);
app.route('/', eventRoutes);
app.route('/', memberRoutes);
app.route('/', postureRoutes);
app.route('/', karteRoutes);
app.route('/', prescriptionRoutes);
app.route('/', feedRoutes);
app.route('/', wellnessRoutes);
app.route('/', checkSheetRoutes);
app.route('/', receiptRoutes);
