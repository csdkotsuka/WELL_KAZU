import { Hono } from 'hono';
import type { AppEnv } from '../env';
import type { DashboardData, EventSummary, ParticipantStatus } from '../../shared/types';
import { computeEventStatus } from '../../shared/constants';
import { requireTherapist } from '../lib/auth';
import { addDays, jstDate } from '../lib/util';
import { getModelName, isAiConfigured } from '../services/ai';

export const dashboardRoutes = new Hono<AppEnv>();

interface EventRow {
  id: string;
  type: 'group' | 'personal';
  title: string;
  description: string | null;
  venue: string | null;
  start_at: string;
  end_at: string;
  capacity: number;
  fee?: number | null;
  status: 'scheduled' | 'ongoing' | 'completed' | 'cancelled';
  reserved_count: number;
  attended_count: number;
  my_status: ParticipantStatus | null;
}

const mapEv = (r: EventRow): EventSummary => ({
  id: r.id,
  type: r.type,
  title: r.title,
  description: r.description,
  venue: r.venue,
  venueAddress: null,
  startAt: r.start_at,
  endAt: r.end_at,
  capacity: r.capacity,
  fee: typeof r.fee === 'number' && Number.isFinite(r.fee) ? r.fee : 0,
  status: computeEventStatus(r.status, r.start_at, r.end_at),
  reservedCount: r.reserved_count,
  attendedCount: r.attended_count,
  myStatus: r.my_status,
  primaryMemberId: null,
  primaryMemberName: null,
  hasFlyer: false,
});

dashboardRoutes.get('/dashboard', requireTherapist, async (c) => {
  const today = jstDate();
  const todayStartUtc = new Date(`${today}T00:00:00+09:00`).toISOString();
  const todayEndUtc = new Date(`${today}T23:59:59+09:00`).toISOString();

  const todayRows = await c.env.DB.prepare(
    `SELECT e.*,
      (SELECT COUNT(*) FROM event_participants ep WHERE ep.event_id = e.id AND ep.status IN ('reserved','attended')) as reserved_count,
      (SELECT COUNT(*) FROM event_participants ep WHERE ep.event_id = e.id AND ep.status = 'attended') as attended_count,
      NULL as my_status
     FROM events e
     WHERE e.status != 'cancelled' AND e.start_at BETWEEN ? AND ?
     ORDER BY e.start_at ASC`,
  )
    .bind(todayStartUtc, todayEndUtc)
    .all<EventRow>();

  const upcomingRows = await c.env.DB.prepare(
    `SELECT e.*,
      (SELECT COUNT(*) FROM event_participants ep WHERE ep.event_id = e.id AND ep.status IN ('reserved','attended')) as reserved_count,
      (SELECT COUNT(*) FROM event_participants ep WHERE ep.event_id = e.id AND ep.status = 'attended') as attended_count,
      NULL as my_status
     FROM events e
     WHERE e.status != 'cancelled' AND e.start_at > ?
     ORDER BY e.start_at ASC LIMIT 5`,
  )
    .bind(todayEndUtc)
    .all<EventRow>();

  const pendingRows = await c.env.DB.prepare(
    `SELECT u.id as member_id, u.name, COUNT(*) as count
     FROM member_risk_tags mrt JOIN users u ON u.id = mrt.member_id
     WHERE mrt.status = 'suggested'
     GROUP BY u.id, u.name`,
  ).all<{ member_id: string; name: string; count: number }>();

  const sevenAgo = addDays(today, -7);
  const lowRows = await c.env.DB.prepare(
    `SELECT member_id, name, done_days FROM (
       SELECT u.id as member_id, u.name,
         (SELECT COUNT(DISTINCT log_date) FROM exercise_logs el WHERE el.member_id = u.id AND el.is_completed = 1 AND el.log_date >= ?) as done_days
       FROM users u
       WHERE u.role = 'member'
         AND EXISTS (SELECT 1 FROM prescriptions p WHERE p.member_id = u.id AND p.status = 'active')
     )
     WHERE done_days <= 2
     ORDER BY done_days ASC`,
  )
    .bind(sevenAgo)
    .all<{ member_id: string; name: string; done_days: number }>();

  const painRows = await c.env.DB.prepare(
    `SELECT u.id as member_id, u.name, el.pain_nrs as latest_pain
     FROM exercise_logs el JOIN users u ON u.id = el.member_id
     WHERE el.pain_nrs >= 5 AND el.log_date >= ?
       AND el.created_at = (SELECT MAX(el2.created_at) FROM exercise_logs el2 WHERE el2.member_id = el.member_id AND el2.pain_nrs IS NOT NULL)
     ORDER BY el.pain_nrs DESC`,
  )
    .bind(sevenAgo)
    .all<{ member_id: string; name: string; latest_pain: number }>();

  const data: DashboardData = {
    todayEvents: todayRows.results.map(mapEv),
    upcomingEvents: upcomingRows.results.map(mapEv),
    pendingSuggestions: pendingRows.results.map((r) => ({ memberId: r.member_id, name: r.name, count: r.count })),
    lowAdherence: lowRows.results.map((r) => ({ memberId: r.member_id, name: r.name, doneDays: r.done_days })),
    painIncrease: painRows.results.map((r) => ({ memberId: r.member_id, name: r.name, latestPain: r.latest_pain })),
    aiMode: isAiConfigured(c.env) ? 'gemini' : 'mock',
    model: getModelName(c.env),
  };
  return c.json({ data });
});
