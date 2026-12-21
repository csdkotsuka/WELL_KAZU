import { Hono } from 'hono';
import { z } from 'zod';
import { CHECK_SHEET_ITEM_IDS } from '../../shared/constants';
import { checkSheetDayInputSchema, checkSheetGoalInputSchema } from '../../shared/schemas';
import type { CheckSheetData, CheckSheetEntry, MemberCheckSheetSummary } from '../../shared/types';
import type { AppEnv } from '../env';
import { requireMember, requireTherapist } from '../lib/auth';
import { fail, jstDate, nowIso, parseBody, parseJson, uid } from '../lib/util';

export const checkSheetRoutes = new Hono<AppEnv>();

const itemsArraySchema = z.array(z.enum(CHECK_SHEET_ITEM_IDS));

interface EntryRow {
  member_id: string;
  day_number: number;
  checked_date: string | null;
  items: string;
  updated_at: string;
}

function mapEntry(r: EntryRow): CheckSheetEntry {
  return {
    dayNumber: r.day_number,
    checkedDate: r.checked_date,
    items: parseJson(r.items, itemsArraySchema, []),
    updatedAt: r.updated_at,
  };
}

// ---------- 会員: 自分の30日チェック表取得 ----------
checkSheetRoutes.get('/me/check-sheet', requireMember, async (c) => {
  const user = c.get('user');
  const [goalRow, entryRows] = await Promise.all([
    c.env.DB.prepare('SELECT goal_text FROM check_sheet_goals WHERE member_id = ?')
      .bind(user.id)
      .first<{ goal_text: string }>(),
    c.env.DB.prepare(
      'SELECT member_id, day_number, checked_date, items, updated_at FROM check_sheet_entries WHERE member_id = ? ORDER BY day_number ASC',
    )
      .bind(user.id)
      .all<EntryRow>(),
  ]);

  const data: CheckSheetData = {
    goalText: goalRow?.goal_text ?? '',
    entries: entryRows.results.map(mapEntry),
  };
  return c.json({ data });
});

// ---------- 会員: 指定日(1〜30日目)のチェック保存 ----------
checkSheetRoutes.put('/me/check-sheet/day/:day', requireMember, async (c) => {
  const user = c.get('user');
  const day = Number(c.req.param('day'));
  if (!Number.isInteger(day) || day < 1 || day > 30) {
    fail(400, 'invalid_day', '日数は 1〜30 の範囲で指定してください');
  }
  const body = await parseBody(c, checkSheetDayInputSchema);
  const now = nowIso();
  const uniqueItems = Array.from(new Set(body.items));
  const checkedDate =
    body.checkedDate !== undefined ? body.checkedDate : uniqueItems.length > 0 ? jstDate() : null;
  if (checkedDate && checkedDate > jstDate()) {
    fail(400, 'invalid_date', '未来の日付は選択できません');
  }

  await c.env.DB.prepare(
    `INSERT INTO check_sheet_entries (id, member_id, day_number, checked_date, items, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(member_id, day_number) DO UPDATE SET
       checked_date = excluded.checked_date,
       items = excluded.items,
       updated_at = excluded.updated_at`,
  )
    .bind(uid(), user.id, day, checkedDate, JSON.stringify(uniqueItems), now)
    .run();

  const saved = await c.env.DB.prepare(
    'SELECT member_id, day_number, checked_date, items, updated_at FROM check_sheet_entries WHERE member_id = ? AND day_number = ?',
  )
    .bind(user.id, day)
    .first<EntryRow>();
  if (!saved) fail(500, 'save_failed', 'チェック表の保存に失敗しました');
  return c.json({ data: mapEntry(saved) });
});

// ---------- 会員: 30日後の目標保存 ----------
checkSheetRoutes.put('/me/check-sheet/goal', requireMember, async (c) => {
  const user = c.get('user');
  const body = await parseBody(c, checkSheetGoalInputSchema);
  const now = nowIso();

  await c.env.DB.prepare(
    `INSERT INTO check_sheet_goals (member_id, goal_text, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(member_id) DO UPDATE SET
       goal_text = excluded.goal_text,
       updated_at = excluded.updated_at`,
  )
    .bind(user.id, body.goalText.trim(), now)
    .run();

  return c.json({ data: { goalText: body.goalText.trim() } });
});

// ---------- 管理者: 個人別チェック表一覧 ----------
checkSheetRoutes.get('/check-sheets', requireTherapist, async (c) => {
  const [membersRes, goalsRes, entriesRes] = await Promise.all([
    c.env.DB.prepare(
      "SELECT id, name, member_code FROM users WHERE role = 'member' ORDER BY member_code ASC, name ASC",
    ).all<{ id: string; name: string; member_code: string | null }>(),
    c.env.DB.prepare('SELECT member_id, goal_text FROM check_sheet_goals').all<{
      member_id: string;
      goal_text: string;
    }>(),
    c.env.DB.prepare(
      'SELECT member_id, day_number, checked_date, items, updated_at FROM check_sheet_entries ORDER BY day_number ASC',
    ).all<EntryRow>(),
  ]);

  const goalMap = new Map<string, string>();
  for (const g of goalsRes.results) {
    goalMap.set(g.member_id, g.goal_text);
  }

  const entryMap = new Map<string, CheckSheetEntry[]>();
  for (const r of entriesRes.results) {
    const arr = entryMap.get(r.member_id) ?? [];
    arr.push(mapEntry(r));
    entryMap.set(r.member_id, arr);
  }

  const list: MemberCheckSheetSummary[] = membersRes.results.map((m) => {
    const entries = entryMap.get(m.id) ?? [];
    const completedDays = entries.filter((e) => e.items.length > 0).length;
    const qualifiedDays = entries.filter((e) => e.items.length >= 2).length;
    return {
      memberId: m.id,
      memberName: m.name,
      memberCode: m.member_code,
      goalText: goalMap.get(m.id) ?? '',
      completedDays,
      qualifiedDays,
      entries,
    };
  });

  return c.json({ data: list });
});
