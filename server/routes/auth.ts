import { Hono } from 'hono';
import type { AppEnv } from '../env';
import {
  emailLoginSchema,
  emailRegisterSchema,
  forgotPasswordSchema,
  personalIntakeSchema,
  qrCheckinExistingSchema,
  qrLinkSchema,
  qrRegisterSchema,
  quickLoginSchema,
  relinkSchema,
  resetPasswordSchema,
  selfKarteUpdateSchema,
  therapistLoginSchema,
  updateMeSchema,
} from '../../shared/schemas';
import type {
  AuthProvidersStatus,
  MemberSelfKarte,
  ParticipantStatus,
  PersonalIntakeData,
  QrEventInfo,
  QrInviteInfo,
} from '../../shared/types';
import {
  clearAuthCookies,
  generateUniqueMemberCode,
  getAppBaseUrl,
  getMe,
  hashPassword,
  issueDeviceCookie,
  issueSessionCookie,
  requireAuth,
  resolveSessionUser,
  verifyPassword,
} from '../lib/auth';
import { fail, nowIso, parseBody, randomToken, sha256, uid } from '../lib/util';
import { getLineOfficialUrl } from '../services/line';
import { sendMail } from '../services/mail';

export const authRoutes = new Hono<AppEnv>();

authRoutes.post('/auth/login', async (c) => {
  const body = await parseBody(c, therapistLoginSchema);
  const normalizedLoginId = body.loginId.trim().toLowerCase();
  const row = await c.env.DB.prepare(
    "SELECT id, role, password_hash FROM users WHERE lower(login_id) = ? AND role = 'therapist'",
  )
    .bind(normalizedLoginId)
    .first<{ id: string; role: 'therapist'; password_hash: string | null }>();

  if (!row || !(await verifyPassword(body.password, row.password_hash))) {
    fail(401, 'invalid_credentials', 'ログインIDまたはパスワードが正しくありません');
  }
  await issueSessionCookie(c, { id: row.id, role: 'therapist' });
  const me = await getMe(c.env.DB, row.id);
  return c.json({ data: me });
});

authRoutes.post('/auth/logout', (c) => {
  clearAuthCookies(c);
  return c.json({ data: { ok: true } });
});

authRoutes.get('/auth/me', async (c) => {
  const user = await resolveSessionUser(c);
  if (!user) return c.json({ data: null });
  const me = await getMe(c.env.DB, user.id);
  return c.json({ data: me });
});

authRoutes.post('/auth/device', async (c) => {
  const user = await resolveSessionUser(c);
  if (!user || user.role !== 'member') {
    return c.json({ data: null });
  }
  const me = await getMe(c.env.DB, user.id);
  return c.json({ data: me });
});

authRoutes.patch('/me', requireAuth, async (c) => {
  const user = c.get('user');
  const body = await parseBody(c, updateMeSchema);
  const sets: string[] = [];
  const vals: unknown[] = [];
  if (body.name !== undefined) {
    sets.push('name = ?');
    vals.push(body.name);
  }
  if (body.nickname !== undefined) {
    sets.push('nickname = ?');
    vals.push(body.nickname || null);
  }
  if (body.email !== undefined) {
    sets.push('email = ?');
    vals.push(body.email ? body.email.trim() : null);
  }
  if (body.fontScale !== undefined) {
    sets.push('font_scale = ?');
    vals.push(body.fontScale);
  }
  if (body.notifyEmail !== undefined) {
    sets.push('notify_email = ?');
    vals.push(body.notifyEmail ? 1 : 0);
  }
  if (body.notifyLine !== undefined) {
    sets.push('notify_line = ?');
    vals.push(body.notifyLine ? 1 : 0);
  }
  if (sets.length > 0) {
    sets.push('updated_at = ?');
    vals.push(nowIso(), user.id);
    await c.env.DB.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).bind(...vals).run();
  }
  const me = await getMe(c.env.DB, user.id);
  return c.json({ data: me });
});

// 認証プロバイダーの有効状態（ボタン表示や友だち追加導線に使用）
authRoutes.get('/auth/providers', (c) => {
  const status: AuthProvidersStatus = {
    line: Boolean(c.env.LINE_CHANNEL_ID?.trim() && c.env.LINE_CHANNEL_SECRET?.trim()),
    google: Boolean(c.env.GOOGLE_CLIENT_ID?.trim() && c.env.GOOGLE_CLIENT_SECRET?.trim()),
    lineOfficialUrl: getLineOfficialUrl(c.env),
    mailConfigured: Boolean(c.env.RESEND_API_KEY?.trim()),
  };
  return c.json({ data: status });
});

// 会員：メールアドレス＋パスワード新規登録（UUID軸）
authRoutes.post('/auth/email/register', async (c) => {
  const body = await parseBody(c, emailRegisterSchema);
  const email = body.email.trim().toLowerCase();

  const existing = await c.env.DB.prepare('SELECT id FROM users WHERE lower(email) = ?')
    .bind(email)
    .first<{ id: string }>();
  if (existing) {
    fail(409, 'email_exists', 'このメールアドレスは既に登録されています');
  }

  const memberId = uid();
  const passwordHash = await hashPassword(body.password);
  const now = nowIso();
  const nickname = body.nickname?.trim() || body.name.trim().split(/\s+/)[0] || body.name.trim();

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO users (id, role, email, password_hash, name, nickname, font_scale, notify_email, notify_line, created_at, updated_at)
       VALUES (?, 'member', ?, ?, ?, ?, 'normal', 1, 1, ?, ?)`,
    ).bind(memberId, email, passwordHash, body.name.trim(), nickname.slice(0, 20), now, now),
    c.env.DB.prepare('INSERT INTO member_profiles (user_id) VALUES (?)').bind(memberId),
  ]);

  await issueDeviceCookie(c, memberId);
  await issueSessionCookie(c, { id: memberId, role: 'member' });
  const me = await getMe(c.env.DB, memberId);
  return c.json({ data: me }, 201);
});

// 会員：メールアドレス＋パスワードログイン
authRoutes.post('/auth/email/login', async (c) => {
  const body = await parseBody(c, emailLoginSchema);
  const email = body.email.trim().toLowerCase();

  const row = await c.env.DB.prepare(
    "SELECT id, password_hash FROM users WHERE lower(email) = ? AND role = 'member'",
  )
    .bind(email)
    .first<{ id: string; password_hash: string | null }>();

  if (!row || !row.password_hash || !(await verifyPassword(body.password, row.password_hash))) {
    fail(401, 'invalid_credentials', 'メールアドレスまたはパスワードが正しくありません');
  }

  await issueDeviceCookie(c, row.id);
  await issueSessionCookie(c, { id: row.id, role: 'member' });
  const me = await getMe(c.env.DB, row.id);
  return c.json({ data: me });
});

// 会員：パスワード再設定メール送信
authRoutes.post('/auth/email/forgot-password', async (c) => {
  const body = await parseBody(c, forgotPasswordSchema);
  const email = body.email.trim().toLowerCase();

  const row = await c.env.DB.prepare(
    "SELECT id, name, nickname FROM users WHERE lower(email) = ? AND role = 'member'",
  )
    .bind(email)
    .first<{ id: string; name: string; nickname: string | null }>();

  if (row) {
    const rawToken = randomToken(32);
    const tokenHash = await sha256(rawToken);
    const now = nowIso();
    const expiresAt = new Date(Date.now() + 3600_000).toISOString();

    await c.env.DB.prepare(
      'INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)',
    )
      .bind(uid(), row.id, tokenHash, expiresAt, now)
      .run();

    const resetUrl = `${getAppBaseUrl(c.env, c.req.url)}/reset-password?token=${encodeURIComponent(rawToken)}`;
    const displayName = row.nickname?.trim() || row.name;
    await sendMail(c.env, {
      recipientUserId: row.id,
      to: email,
      purpose: 'password_reset',
      subject: '【WELL_KAZU】パスワード再設定のご案内',
      text: `${displayName} さん\n\nパスワード再設定のリクエストを受け付けました。\n下記のリンクから1時間以内に新しいパスワードを設定してください。\n\n${resetUrl}\n\nお心当たりがない場合は、このメールを破棄してください。`,
    });
  }

  // アカウント存在有無を推測されないよう常に同じ成功メッセージを返す
  return c.json({
    data: {
      ok: true,
      message: 'ご登録のメールアドレス宛に再設定用の案内を送信しました。',
    },
  });
});

// 会員：パスワード再設定確定
authRoutes.post('/auth/email/reset-password', async (c) => {
  const body = await parseBody(c, resetPasswordSchema);
  const tokenHash = await sha256(body.token);
  const now = nowIso();

  const row = await c.env.DB.prepare(
    'SELECT id, user_id, expires_at, used_at FROM password_reset_tokens WHERE token_hash = ?',
  )
    .bind(tokenHash)
    .first<{ id: string; user_id: string; expires_at: string; used_at: string | null }>();

  if (!row || row.used_at || row.expires_at < now) {
    fail(400, 'invalid_token', '再設定リンクが無効か、有効期限が切れています。もう一度お手続きください');
  }

  const passwordHash = await hashPassword(body.password);
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').bind(
      passwordHash,
      now,
      row.user_id,
    ),
    c.env.DB.prepare('UPDATE password_reset_tokens SET used_at = ? WHERE id = ?').bind(now, row.id),
  ]);

  return c.json({ data: { ok: true } });
});

function parseStrArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

authRoutes.get('/me/karte', requireAuth, async (c) => {
  const user = c.get('user');
  const uRow = await c.env.DB.prepare('SELECT birth_date FROM users WHERE id = ?')
    .bind(user.id)
    .first<{ birth_date: string | null }>();
  const pRow = await c.env.DB.prepare(
    'SELECT gender, phone, emergency_contact FROM member_profiles WHERE user_id = ?',
  )
    .bind(user.id)
    .first<{ gender: string | null; phone: string | null; emergency_contact: string | null }>();
  const iRow = await c.env.DB.prepare(
    'SELECT medical_history, pain_areas, symptoms, bp_systolic, bp_diastolic, fall_history, created_at FROM intake_forms WHERE member_id = ? ORDER BY created_at DESC LIMIT 1',
  )
    .bind(user.id)
    .first<{
      medical_history: string;
      pain_areas: string;
      symptoms: string | null;
      bp_systolic: number | null;
      bp_diastolic: number | null;
      fall_history: number | null;
      created_at: string;
    }>();

  const data: MemberSelfKarte = {
    birthDate: uRow?.birth_date ?? null,
    gender: pRow?.gender ?? null,
    phone: pRow?.phone ?? null,
    emergencyContact: pRow?.emergency_contact ?? null,
    medicalHistory: parseStrArray(iRow?.medical_history),
    painAreas: parseStrArray(iRow?.pain_areas),
    symptoms: iRow?.symptoms ?? null,
    bpSystolic: iRow?.bp_systolic ?? null,
    bpDiastolic: iRow?.bp_diastolic ?? null,
    fallHistory: iRow?.fall_history ?? null,
    updatedAt: iRow?.created_at ?? null,
  };
  return c.json({ data });
});

authRoutes.put('/me/karte', requireAuth, async (c) => {
  const user = c.get('user');
  const body = await parseBody(c, selfKarteUpdateSchema);
  const now = nowIso();

  if (body.birthDate !== undefined) {
    await c.env.DB.prepare('UPDATE users SET birth_date = ?, updated_at = ? WHERE id = ?')
      .bind(body.birthDate || null, now, user.id)
      .run();
  }

  await c.env.DB.prepare(
    `INSERT INTO member_profiles (user_id, gender, phone, emergency_contact)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       gender = excluded.gender,
       phone = excluded.phone,
       emergency_contact = excluded.emergency_contact`,
  )
    .bind(user.id, body.gender ?? null, body.phone ?? null, body.emergencyContact ?? null)
    .run();

  await c.env.DB.prepare(
    'INSERT INTO intake_forms (id, member_id, medical_history, pain_areas, symptoms, bp_systolic, bp_diastolic, fall_history, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
  )
    .bind(
      uid(),
      user.id,
      JSON.stringify(body.medicalHistory),
      JSON.stringify(body.painAreas),
      body.symptoms ?? null,
      body.bpSystolic ?? null,
      body.bpDiastolic ?? null,
      body.fallHistory ?? null,
      now,
    )
    .run();

  const data: MemberSelfKarte = {
    birthDate: body.birthDate ? body.birthDate : null,
    gender: body.gender ?? null,
    phone: body.phone ?? null,
    emergencyContact: body.emergencyContact ?? null,
    medicalHistory: body.medicalHistory,
    painAreas: body.painAreas,
    symptoms: body.symptoms ?? null,
    bpSystolic: body.bpSystolic ?? null,
    bpDiastolic: body.bpDiastolic ?? null,
    fallHistory: body.fallHistory ?? null,
    updatedAt: now,
  };
  return c.json({ data });
});

authRoutes.get('/me/personal-intake', requireAuth, async (c) => {
  const user = c.get('user');
  const row = await c.env.DB.prepare(
    'SELECT data_json, agreed_at FROM personal_intakes WHERE member_id = ?',
  )
    .bind(user.id)
    .first<{ data_json: string; agreed_at: string | null }>();
  if (!row) return c.json({ data: null });
  try {
    const parsed = personalIntakeSchema.safeParse(JSON.parse(row.data_json));
    if (!parsed.success) return c.json({ data: null });
    const data: PersonalIntakeData = { ...parsed.data, agreedAt: row.agreed_at };
    return c.json({ data });
  } catch {
    return c.json({ data: null });
  }
});

authRoutes.put('/me/personal-intake', requireAuth, async (c) => {
  const user = c.get('user');
  const body = await parseBody(c, personalIntakeSchema);
  const now = nowIso();
  const agreedAt = body.agreed ? now : null;

  await c.env.DB.prepare(
    `INSERT INTO personal_intakes (member_id, data_json, agreed_at, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(member_id) DO UPDATE SET
       data_json = excluded.data_json,
       agreed_at = COALESCE(excluded.agreed_at, personal_intakes.agreed_at),
       updated_at = excluded.updated_at`,
  )
    .bind(user.id, JSON.stringify(body), agreedAt, now)
    .run();

  const data: PersonalIntakeData = { ...body, agreedAt };
  return c.json({ data });
});

// 会場QRコードの解決
authRoutes.get('/auth/qr/event/:token', async (c) => {
  const token = c.req.param('token');
  const ev = await c.env.DB.prepare(
    "SELECT id, title, start_at, venue FROM events WHERE checkin_token = ? AND status != 'cancelled'",
  )
    .bind(token)
    .first<{ id: string; title: string; start_at: string; venue: string | null }>();
  if (!ev) fail(404, 'not_found', '有効なイベントQRコードが見つかりません');

  const user = await resolveSessionUser(c);
  let linkedMember = null;
  let participantStatus: ParticipantStatus | null = null;
  if (user && user.role === 'member') {
    linkedMember = await getMe(c.env.DB, user.id);
    const ep = await c.env.DB.prepare('SELECT status FROM event_participants WHERE event_id = ? AND member_id = ?')
      .bind(ev.id, user.id)
      .first<{ status: ParticipantStatus }>();
    participantStatus = ep?.status ?? null;
  }

  const res: QrEventInfo = {
    event: { id: ev.id, title: ev.title, startAt: ev.start_at, venue: ev.venue },
    linkedMember,
    participantStatus,
  };
  return c.json({ data: res });
});

// 招待/再連携QRの解決
authRoutes.get('/auth/qr/invite/:code', async (c) => {
  const code = c.req.param('code');
  const row = await c.env.DB.prepare(
    "SELECT name, member_code, invite_expires_at FROM users WHERE invite_code = ? AND role = 'member'",
  )
    .bind(code)
    .first<{ name: string; member_code: string | null; invite_expires_at: string | null }>();

  if (!row || !row.member_code) fail(404, 'not_found', '招待QRコードが無効です');
  if (row.invite_expires_at && row.invite_expires_at < nowIso()) {
    fail(400, 'expired', '招待QRコードの有効期限が切れています');
  }
  const info: QrInviteInfo = { memberName: row.name, memberCode: row.member_code };
  return c.json({ data: info });
});

// 会場QRからの初回登録 → 会員ID発行 + 端末連携 + 当日チェックイン
authRoutes.post('/auth/qr/register', async (c) => {
  const body = await parseBody(c, qrRegisterSchema);
  const ev = await c.env.DB.prepare(
    "SELECT id, therapist_id FROM events WHERE checkin_token = ? AND status != 'cancelled'",
  )
    .bind(body.eventToken)
    .first<{ id: string; therapist_id: string }>();
  if (!ev) fail(404, 'not_found', '有効なイベントQRコードが見つかりません');

  const memberId = uid();
  const memberCode = await generateUniqueMemberCode(c.env.DB);
  const now = nowIso();
  const nickname = body.nickname?.trim() || body.name.split(/\s+/)[0] || body.name;

  await c.env.DB.batch([
    c.env.DB.prepare(
      "INSERT INTO users (id, role, member_code, name, nickname, birth_date, font_scale, created_at, updated_at) VALUES (?, 'member', ?, ?, ?, ?, 'normal', ?, ?)",
    ).bind(memberId, memberCode, body.name, nickname, body.birthDate || null, now, now),
    c.env.DB.prepare('INSERT INTO member_profiles (user_id, therapist_id) VALUES (?, ?)').bind(memberId, ev.therapist_id),
    c.env.DB.prepare(
      "INSERT INTO event_participants (event_id, member_id, status, reserved_at, checked_in_at, checkin_method) VALUES (?, ?, 'attended', ?, ?, 'qr')",
    ).bind(ev.id, memberId, now, now),
  ]);

  await issueDeviceCookie(c, memberId);
  await issueSessionCookie(c, { id: memberId, role: 'member' });
  const me = await getMe(c.env.DB, memberId);
  return c.json({ data: me }, 201);
});

// 会場QRから登録済み参加者がワンタップで端末連携＋出席登録
authRoutes.post('/auth/qr/checkin-existing', async (c) => {
  const body = await parseBody(c, qrCheckinExistingSchema);
  const ev = await c.env.DB.prepare(
    "SELECT id, title FROM events WHERE checkin_token = ? AND status != 'cancelled'",
  )
    .bind(body.eventToken)
    .first<{ id: string; title: string }>();
  if (!ev) fail(404, 'not_found', '有効なイベントQRコードが見つかりません');

  const member = await c.env.DB.prepare("SELECT id FROM users WHERE id = ? AND role = 'member'")
    .bind(body.memberId)
    .first<{ id: string }>();
  if (!member) fail(404, 'not_found', '参加者が見つかりません');

  const now = nowIso();
  await c.env.DB.prepare(
    `INSERT INTO event_participants (event_id, member_id, status, reserved_at, checked_in_at, checkin_method)
     VALUES (?, ?, 'attended', ?, ?, 'qr')
     ON CONFLICT(event_id, member_id) DO UPDATE SET status = 'attended', checked_in_at = COALESCE(checked_in_at, ?), checkin_method = 'qr'`,
  )
    .bind(ev.id, member.id, now, now, now)
    .run();

  await issueDeviceCookie(c, member.id);
  await issueSessionCookie(c, { id: member.id, role: 'member' });
  const me = await getMe(c.env.DB, member.id);
  return c.json({ data: { me, title: ev.title } });
});

// 個人招待/再連携QRでの端末連携
authRoutes.post('/auth/qr/link', async (c) => {
  const body = await parseBody(c, qrLinkSchema);
  const row = await c.env.DB.prepare(
    "SELECT id, invite_expires_at FROM users WHERE invite_code = ? AND role = 'member'",
  )
    .bind(body.inviteCode)
    .first<{ id: string; invite_expires_at: string | null }>();

  if (!row) fail(404, 'not_found', '招待QRコードが無効です');
  if (row.invite_expires_at && row.invite_expires_at < nowIso()) {
    fail(400, 'expired', '招待QRコードの有効期限が切れています');
  }

  await issueDeviceCookie(c, row.id);
  await issueSessionCookie(c, { id: row.id, role: 'member' });
  const me = await getMe(c.env.DB, row.id);
  return c.json({ data: me });
});

// かんたんログイン用の参加者一覧（全員分を返す）
authRoutes.get('/auth/quick-members', async (c) => {
  const rows = await c.env.DB.prepare(
    "SELECT id, name, nickname, member_code FROM users WHERE role = 'member' ORDER BY name_kana ASC, name ASC",
  ).all<{ id: string; name: string; nickname: string | null; member_code: string | null }>();
  return c.json({
    data: rows.results.map((r) => ({ id: r.id, name: r.name, nickname: r.nickname, memberCode: r.member_code })),
  });
});

// 参加者を選択してワンタップログイン
authRoutes.post('/auth/quick-login', async (c) => {
  const body = await parseBody(c, quickLoginSchema);
  const row = await c.env.DB.prepare("SELECT id FROM users WHERE id = ? AND role = 'member'")
    .bind(body.memberId)
    .first<{ id: string }>();
  if (!row) fail(404, 'not_found', '参加者が見つかりません');

  await issueDeviceCookie(c, row.id);
  await issueSessionCookie(c, { id: row.id, role: 'member' });
  const me = await getMe(c.env.DB, row.id);
  return c.json({ data: me });
});

// 会員ID（＋生年月日は任意）で端末を連携
authRoutes.post('/auth/relink', async (c) => {
  const body = await parseBody(c, relinkSchema);
  const birth = body.birthDate?.trim();
  const row = birth
    ? await c.env.DB.prepare("SELECT id FROM users WHERE member_code = ? AND birth_date = ? AND role = 'member'")
        .bind(body.memberCode, birth)
        .first<{ id: string }>()
    : await c.env.DB.prepare("SELECT id FROM users WHERE member_code = ? AND role = 'member'")
        .bind(body.memberCode)
        .first<{ id: string }>();

  if (!row) {
    fail(401, 'not_matched', '会員IDが見つかりません');
  }

  await issueDeviceCookie(c, row.id);
  await issueSessionCookie(c, { id: row.id, role: 'member' });
  const me = await getMe(c.env.DB, row.id);
  return c.json({ data: me });
});
