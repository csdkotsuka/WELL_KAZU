import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { AppEnv, Env } from '../../server/env';
import { authRoutes } from '../../server/routes/auth';
import { dashboardRoutes } from '../../server/routes/dashboard';
import { eventRoutes } from '../../server/routes/events';
import { feedRoutes } from '../../server/routes/feed';
import { karteRoutes } from '../../server/routes/karte';
import { memberRoutes } from '../../server/routes/members';
import { postureRoutes } from '../../server/routes/posture';
import { prescriptionRoutes } from '../../server/routes/prescriptions';

const app = new Hono<AppEnv>().basePath('/api');

app.onError((err, c) => {
  if (err instanceof HTTPException) {
    return err.getResponse();
  }
  const msg = err instanceof Error ? err.message : 'サーバーエラーが発生しました';
  return c.json({ error: { code: 'internal_error', message: msg } }, 500);
});

app.get('/health', (c) => c.json({ data: { ok: true } }));

app.route('/', authRoutes);
app.route('/', dashboardRoutes);
app.route('/', eventRoutes);
app.route('/', memberRoutes);
app.route('/', postureRoutes);
app.route('/', karteRoutes);
app.route('/', prescriptionRoutes);
app.route('/', feedRoutes);

export const onRequest: PagesFunction<Env> = (context) => {
  return app.fetch(context.request, context.env);
};
