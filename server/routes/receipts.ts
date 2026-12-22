import { Hono } from 'hono';
import type { AppEnv } from '../env';
import {
  calculatePersonalFee,
  computeDurationMinutes,
  computeEventStatus,
  DEFAULT_APP_SETTINGS,
} from '../../shared/constants';
import { appSettingsUpdateSchema, issueReceiptSchema } from '../../shared/schemas';
import type { AppSettings, EventType, ParticipantStatus, ReceiptData } from '../../shared/types';
import { requireAuth, requireTherapist } from '../lib/auth';
import { fail, jstDate, nowIso, parseBody, uid } from '../lib/util';

export const receiptRoutes = new Hono<AppEnv>();

let receiptsSchemaVerified = false;

/**
 * 本番D1で 0014_receipts_and_fees.sql が未適用の場合でも動作を止めないための冪等なスキーマ補完。
 * 既に適用済みの場合は isolate 内で1回だけ確認してスキップする。
 */
export async function ensureReceiptsSchema(db: D1Database, force = false): Promise<void> {
  if (receiptsSchemaVerified && !force) return;
  try {
    const cols = await db.prepare('PRAGMA table_info(events)').all<{ name: string }>();
    const hasFee = cols.results.some((c) => c.name === 'fee');
    if (!hasFee) {
      try {
        await db.prepare('ALTER TABLE events ADD COLUMN fee INTEGER NOT NULL DEFAULT 0').run();
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (!msg.includes('duplicate column')) throw err;
      }
    }

    await db
      .prepare(
        `CREATE TABLE IF NOT EXISTS app_settings (
           key TEXT PRIMARY KEY,
           value TEXT NOT NULL,
           updated_at TEXT NOT NULL
         )`,
      )
      .run();

    const now = nowIso();
    await db.batch([
      db
        .prepare('INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)')
        .bind('personal_hourly_rate', String(DEFAULT_APP_SETTINGS.personalHourlyRate), now),
      db
        .prepare('INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)')
        .bind('issuer_postal_code', DEFAULT_APP_SETTINGS.issuerPostalCode, now),
      db
        .prepare('INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)')
        .bind('issuer_address', DEFAULT_APP_SETTINGS.issuerAddress, now),
      db
        .prepare('INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)')
        .bind('issuer_name', DEFAULT_APP_SETTINGS.issuerName, now),
    ]);

    await db
      .prepare(
        `CREATE TABLE IF NOT EXISTS receipts (
           id TEXT PRIMARY KEY,
           receipt_number TEXT NOT NULL UNIQUE,
           event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
           member_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
           recipient_name TEXT NOT NULL,
           amount INTEGER NOT NULL,
           description TEXT NOT NULL,
           issued_at TEXT NOT NULL,
           created_at TEXT NOT NULL,
           UNIQUE(event_id, member_id)
         )`,
      )
      .run();

    await db
      .prepare('CREATE INDEX IF NOT EXISTS idx_receipts_member ON receipts(member_id, issued_at DESC)')
      .run();

    receiptsSchemaVerified = true;
  } catch {
    // 権限や一時エラー時は次回リトライできるようにフラグを立てない
  }
}

export async function loadAppSettings(db: D1Database): Promise<AppSettings> {
  await ensureReceiptsSchema(db);
  const settings: AppSettings = {
    personalHourlyRate: DEFAULT_APP_SETTINGS.personalHourlyRate,
    issuerPostalCode: DEFAULT_APP_SETTINGS.issuerPostalCode,
    issuerAddress: DEFAULT_APP_SETTINGS.issuerAddress,
    issuerName: DEFAULT_APP_SETTINGS.issuerName,
  };
  try {
    const rows = await db
      .prepare('SELECT key, value FROM app_settings')
      .all<{ key: string; value: string }>();
    for (const r of rows.results) {
      if (r.key === 'personal_hourly_rate') {
        const parsed = Number(r.value);
        if (Number.isFinite(parsed) && parsed >= 0) {
          settings.personalHourlyRate = Math.round(parsed);
        }
      } else if (r.key === 'issuer_postal_code' && r.value.trim()) {
        settings.issuerPostalCode = r.value.trim();
      } else if (r.key === 'issuer_address' && r.value.trim()) {
        settings.issuerAddress = r.value.trim();
      } else if (r.key === 'issuer_name' && r.value.trim()) {
        settings.issuerName = r.value.trim();
      }
    }
  } catch {
    // 0014 マイグレーション未適用時はデフォルト設定を返す
  }
  return settings;
}

function buildReceiptDescription(eventType: EventType, eventTitle: string, durationMinutes: number): string {
  if (eventType === 'personal') {
    const dur = durationMinutes > 0 ? `（${durationMinutes}分）` : '';
    return `パーソナルトレーニング指導料として${dur}`;
  }
  return `${eventTitle} 参加費として`;
}

function generateReceiptNumber(startAtIso: string): string {
  const ymd = jstDate(new Date(startAtIso)).replaceAll('-', '');
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  const rand = String(((arr[0] ?? 0) % 9000) + 1000);
  return `WL-${ymd}-${rand}`;
}

interface ReceiptCandidateRow {
  event_id: string;
  event_type: EventType;
  event_title: string;
  start_at: string;
  end_at: string;
  venue: string | null;
  fee: number | null;
  event_status: 'scheduled' | 'ongoing' | 'completed' | 'cancelled';
  member_id: string;
  member_name: string;
  participant_status: ParticipantStatus;
  receipt_number: string | null;
  receipt_amount: number | null;
  receipt_description: string | null;
  receipt_issued_at: string | null;
}

function mapReceiptRow(r: ReceiptCandidateRow, settings: AppSettings): ReceiptData {
  const durationMinutes = computeDurationMinutes(r.start_at, r.end_at);
  const computedEventStatus = computeEventStatus(r.event_status, r.start_at, r.end_at);
  const rawFee = typeof r.fee === 'number' && r.fee > 0 ? r.fee : 0;
  const effectiveFee =
    rawFee > 0
      ? rawFee
      : r.event_type === 'personal'
        ? calculatePersonalFee(r.start_at, r.end_at, settings.personalHourlyRate)
        : 0;
  const amount = effectiveFee > 0 ? effectiveFee : (r.receipt_amount ?? 0);
  const canDownload =
    amount > 0 &&
    (r.participant_status === 'attended' ||
      Boolean(r.receipt_number) ||
      (r.event_type === 'personal' && computedEventStatus === 'completed'));

  return {
    receiptNumber: r.receipt_number,
    eventId: r.event_id,
    eventType: r.event_type,
    eventTitle: r.event_title,
    eventStartAt: r.start_at,
    eventEndAt: r.end_at,
    durationMinutes,
    venue: r.venue,
    memberId: r.member_id,
    recipientName: r.member_name,
    amount,
    hourlyRate: r.event_type === 'personal' ? settings.personalHourlyRate : null,
    description: r.receipt_description ?? buildReceiptDescription(r.event_type, r.event_title, durationMinutes),
    issuedAt: r.receipt_issued_at ?? r.start_at,
    issuerPostalCode: settings.issuerPostalCode,
    issuerAddress: settings.issuerAddress,
    issuerName: settings.issuerName,
    participantStatus: r.participant_status,
    canDownload,
  };
}

// 管理者設定の取得（パーソナル時間単価・領収書発行元情報）
receiptRoutes.get('/settings', requireTherapist, async (c) => {
  const settings = await loadAppSettings(c.env.DB);
  return c.json({ data: settings });
});

// 管理者設定の更新
receiptRoutes.patch('/settings', requireTherapist, async (c) => {
  await ensureReceiptsSchema(c.env.DB);
  const body = await parseBody(c, appSettingsUpdateSchema);
  const now = nowIso();
  const pairs: Array<[string, string]> = [
    ['personal_hourly_rate', String(body.personalHourlyRate)],
  ];
  if (body.issuerPostalCode !== undefined) {
    pairs.push(['issuer_postal_code', body.issuerPostalCode]);
  }
  if (body.issuerAddress !== undefined) {
    pairs.push(['issuer_address', body.issuerAddress]);
  }
  if (body.issuerName !== undefined) {
    pairs.push(['issuer_name', body.issuerName]);
  }

  await c.env.DB.batch(
    pairs.map(([k, v]) =>
      c.env.DB.prepare(
        `INSERT INTO app_settings (key, value, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      ).bind(k, v, now),
    ),
  );

  const settings = await loadAppSettings(c.env.DB);
  return c.json({ data: settings });
});

// 領収書対象一覧（顧客は自分の参加・予約イベント、管理者は memberId/eventId 絞込可）
receiptRoutes.get('/receipts', requireAuth, async (c) => {
  const user = c.get('user');
  const settings = await loadAppSettings(c.env.DB);

  const where: string[] = [
    "e.status != 'cancelled'",
    "ep.status IN ('attended', 'reserved')",
  ];
  const binds: unknown[] = [];

  if (user.role === 'member') {
    where.push('ep.member_id = ?');
    binds.push(user.id);
  } else {
    const memberId = c.req.query('memberId');
    const eventId = c.req.query('eventId');
    if (memberId) {
      where.push('ep.member_id = ?');
      binds.push(memberId);
    }
    if (eventId) {
      where.push('ep.event_id = ?');
      binds.push(eventId);
    }
  }

  try {
    const rows = await c.env.DB.prepare(
      `SELECT
        e.id as event_id,
        e.type as event_type,
        e.title as event_title,
        e.start_at,
        e.end_at,
        e.venue,
        e.fee,
        e.status as event_status,
        ep.member_id,
        u.name as member_name,
        ep.status as participant_status,
        rc.receipt_number,
        rc.amount as receipt_amount,
        rc.description as receipt_description,
        rc.issued_at as receipt_issued_at
       FROM event_participants ep
       JOIN events e ON e.id = ep.event_id
       JOIN users u ON u.id = ep.member_id
       LEFT JOIN receipts rc ON rc.event_id = ep.event_id AND rc.member_id = ep.member_id
       WHERE ${where.join(' AND ')}
       ORDER BY e.start_at DESC`,
    )
      .bind(...binds)
      .all<ReceiptCandidateRow>();

    const list = rows.results
      .map((r) => mapReceiptRow(r, settings))
      .filter((item) => item.amount > 0);
    return c.json({ data: list });
  } catch {
    return c.json({ data: [] as ReceiptData[] });
  }
});

async function getOrIssueReceipt(
  db: D1Database,
  eventId: string,
  memberId: string,
  isTherapist: boolean,
): Promise<ReceiptData> {
  const settings = await loadAppSettings(db);
  const row = await db
    .prepare(
      `SELECT
        e.id as event_id,
        e.type as event_type,
        e.title as event_title,
        e.start_at,
        e.end_at,
        e.venue,
        e.fee,
        e.status as event_status,
        ep.member_id,
        u.name as member_name,
        ep.status as participant_status,
        rc.receipt_number,
        rc.amount as receipt_amount,
        rc.description as receipt_description,
        rc.issued_at as receipt_issued_at
       FROM event_participants ep
       JOIN events e ON e.id = ep.event_id
       JOIN users u ON u.id = ep.member_id
       LEFT JOIN receipts rc ON rc.event_id = ep.event_id AND rc.member_id = ep.member_id
       WHERE ep.event_id = ? AND ep.member_id = ? AND e.status != 'cancelled'`,
    )
    .bind(eventId, memberId)
    .first<ReceiptCandidateRow>();

  if (!row || row.participant_status === 'cancelled') {
    fail(404, 'not_found', '対象の参加記録が見つかりません');
  }

  const mapped = mapReceiptRow(row, settings);
  if (mapped.amount <= 0) {
    fail(400, 'no_fee', '参加費が設定されていないイベントのため領収書を発行できません');
  }
  if (!isTherapist && !mapped.canDownload) {
    fail(403, 'not_attended', '出席確認後に領収書をダウンロードできます');
  }

  const now = nowIso();
  if (!row.receipt_number) {
    const receiptNumber = generateReceiptNumber(row.start_at);
    const issuedAt = now;
    try {
      await db
        .prepare(
          `INSERT INTO receipts (id, receipt_number, event_id, member_id, recipient_name, amount, description, issued_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(event_id, member_id) DO UPDATE SET
             recipient_name = excluded.recipient_name,
             amount = excluded.amount,
             description = excluded.description`,
        )
        .bind(
          uid(),
          receiptNumber,
          eventId,
          memberId,
          mapped.recipientName,
          mapped.amount,
          mapped.description,
          issuedAt,
          now,
        )
        .run();
    } catch {
      // 競合時・マイグレーション未適用時でも返却継続
    }
    return {
      ...mapped,
      receiptNumber,
      issuedAt,
      canDownload: true,
    };
  }

  // イベント金額や宛名が後から更新された場合は最新値を反映
  if (row.receipt_amount !== mapped.amount || row.member_name !== mapped.recipientName) {
    try {
      await db
        .prepare(
          'UPDATE receipts SET recipient_name = ?, amount = ?, description = ? WHERE event_id = ? AND member_id = ?',
        )
        .bind(mapped.recipientName, mapped.amount, mapped.description, eventId, memberId)
        .run();
    } catch {
      // ignore
    }
  }

  return { ...mapped, canDownload: true };
}

// 領収書データ取得（未発行なら採番・保存して返却）
receiptRoutes.get('/receipts/:eventId', requireAuth, async (c) => {
  const user = c.get('user');
  const eventId = c.req.param('eventId');
  const requestedMemberId = c.req.query('memberId');
  const targetMemberId = user.role === 'therapist' && requestedMemberId ? requestedMemberId : user.id;

  if (user.role === 'member' && requestedMemberId && requestedMemberId !== user.id) {
    fail(403, 'forbidden', '他の会員の領収書は閲覧できません');
  }

  const data = await getOrIssueReceipt(c.env.DB, eventId, targetMemberId, user.role === 'therapist');
  return c.json({ data });
});

// 管理者が指定参加者の領収書を発行（顧客側からもダウンロード可能にする）
receiptRoutes.post('/receipts/:eventId/issue', requireTherapist, async (c) => {
  const eventId = c.req.param('eventId');
  const body = await parseBody(c, issueReceiptSchema);
  const data = await getOrIssueReceipt(c.env.DB, eventId, body.memberId, true);
  return c.json({ data });
});
