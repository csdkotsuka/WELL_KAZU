import { Hono } from 'hono';
import { z } from 'zod';
import { checkSheetDayInputSchema, checkSheetGoalInputSchema } from '../../shared/schemas';
import type {
  CheckSheetCatalogItem,
  CheckSheetData,
  CheckSheetEntry,
  MemberCheckSheetSummary,
} from '../../shared/types';
import type { AppEnv } from '../env';
import { requireMember, requireTherapist } from '../lib/auth';
import { fail, jstDate, nowIso, parseBody, parseJson, uid } from '../lib/util';

export const checkSheetRoutes = new Hono<AppEnv>();

const itemsArraySchema = z.array(z.string());

/**
 * 過去のチェック表に保存されている旧キー（4種目／6種目時代の短縮キー）を
 * exercises テーブルの正規IDへ変換する互換マップ。
 * これにより過去実績を一切失わずに単一マスター（exercises）へ統合する。
 */
const LEGACY_KEY_TO_EXERCISE_ID: Readonly<Record<string, string>> = {
  mermaid: 'ex1',
  pelvis: 'ex2',
  marching: 'ex3',
  tiptoe: 'ex4',
  airplane: 'ex5',
  twist: 'ex6',
};

const FALLBACK_LABELS: Readonly<Record<string, string>> = {
  ex1: 'マーメイド伸び',
  ex2: '骨盤ゆらゆら',
  ex3: '座って足踏み・股上げ',
  ex4: 'つま先3秒キープ',
  ex5: '飛行機ポーズ',
  ex6: '踏み込みツイスト',
};

function normalizeItemId(rawId: string): string {
  return LEGACY_KEY_TO_EXERCISE_ID[rawId] ?? rawId;
}

function normalizeItems(rawItems: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of rawItems) {
    const id = normalizeItemId(raw);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

interface EntryRow {
  member_id: string;
  day_number: number;
  checked_date: string | null;
  items: string;
  updated_at: string;
}

function mapEntry(r: EntryRow): CheckSheetEntry {
  const parsed = parseJson(r.items, itemsArraySchema, []);
  return {
    dayNumber: r.day_number,
    checkedDate: r.checked_date,
    items: normalizeItems(parsed),
    updatedAt: r.updated_at,
  };
}

/**
 * DBの exercises テーブルを単一情報源としてチェックリストの種目一覧を生成する。
 * 過去記録にだけ残っているIDがあれば末尾に自動補完し、実績が消えないようにする。
 */
async function loadCatalog(db: D1Database, observedIds: Iterable<string> = []): Promise<CheckSheetCatalogItem[]> {
  const rows = await db
    .prepare('SELECT id, name FROM exercises ORDER BY id ASC')
    .all<{ id: string; name: string }>();

  const catalog: CheckSheetCatalogItem[] = rows.results.map((r, idx) => ({
    id: r.id,
    num: idx + 1,
    label: r.name,
  }));

  const known = new Set(catalog.map((c) => c.id));
  for (const id of observedIds) {
    if (!known.has(id)) {
      known.add(id);
      catalog.push({
        id,
        num: catalog.length + 1,
        label: FALLBACK_LABELS[id] ?? id,
      });
    }
  }
  return catalog;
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

  const entries = entryRows.results.map(mapEntry);
  const observedIds = entries.flatMap((e) => e.items);
  const catalog = await loadCatalog(c.env.DB, observedIds);

  const data: CheckSheetData = {
    catalog,
    goalText: goalRow?.goal_text ?? '',
    entries,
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

  // 正規化した種目IDが DB exercises（または過去互換キー）に存在することを検証
  const normalized = normalizeItems(body.items);
  const catalog = await loadCatalog(c.env.DB);
  const validIds = new Set([...catalog.map((x) => x.id), ...Object.values(LEGACY_KEY_TO_EXERCISE_ID)]);
  const uniqueItems = normalized.filter((id) => validIds.has(id));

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

// ---------- 管理者: 統一チェックリストの種目マスター取得（DB exercises 準拠） ----------
checkSheetRoutes.get('/check-sheets/catalog', requireTherapist, async (c) => {
  const entriesRes = await c.env.DB.prepare('SELECT items FROM check_sheet_entries').all<{ items: string }>();
  const observedIds: string[] = [];
  for (const row of entriesRes.results) {
    observedIds.push(...normalizeItems(parseJson(row.items, itemsArraySchema, [])));
  }
  const catalog = await loadCatalog(c.env.DB, observedIds);
  return c.json({ data: catalog });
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
