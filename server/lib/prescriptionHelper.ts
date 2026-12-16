import { z } from 'zod';
import { RISK_TAG_CODES, type RiskTagCode } from '../../shared/constants';
import type { Exercise, PrescriptionDetail, PrescriptionItem } from '../../shared/types';
import { mediaUrl, parseJson } from './util';

const stringArray = z.array(z.string());
const riskTagArray = z.array(z.enum(RISK_TAG_CODES));

export interface ExerciseRow {
  id: string;
  name: string;
  description: string;
  steps: string;
  cautions: string;
  illustration_key: string | null;
  video_url: string | null;
  posture: 'standing' | 'sitting' | 'lying';
  contraindicated_tags: string;
  alternative_exercise_id: string | null;
  default_reps: number | null;
  default_sets: number | null;
  default_hold_sec: number | null;
}

export function mapExercise(r: ExerciseRow): Exercise {
  return {
    id: r.id,
    name: r.name,
    description: r.description,
    steps: parseJson(r.steps, stringArray, []),
    cautions: r.cautions,
    illustrationUrl: mediaUrl(r.illustration_key),
    videoUrl: r.video_url,
    posture: r.posture,
    contraindicatedTags: parseJson(r.contraindicated_tags, riskTagArray, []),
    alternativeExerciseId: r.alternative_exercise_id,
    defaultReps: r.default_reps,
    defaultSets: r.default_sets,
    defaultHoldSec: r.default_hold_sec,
  };
}

export async function loadPrescriptionDetail(db: D1Database, prescriptionId: string): Promise<PrescriptionDetail | null> {
  const row = await db
    .prepare(
      `SELECT p.id, p.member_id, u.name as member_name, u.member_code, t.name as therapist_name,
              p.title, p.note, p.source, p.status, p.created_at
       FROM prescriptions p
       LEFT JOIN users u ON u.id = p.member_id
       JOIN users t ON t.id = p.therapist_id
       WHERE p.id = ?`,
    )
    .bind(prescriptionId)
    .first<{
      id: string;
      member_id: string | null;
      member_name: string | null;
      member_code: string | null;
      therapist_name: string;
      title: string;
      note: string | null;
      source: string;
      status: string;
      created_at: string;
    }>();
  if (!row) return null;

  const itemRows = await db
    .prepare(
      `SELECT pi.id, pi.reps, pi.sets, pi.hold_sec, pi.frequency, pi.note,
              e.id as ex_id, e.name, e.description, e.steps, e.cautions, e.illustration_key,
              e.video_url, e.posture, e.contraindicated_tags, e.alternative_exercise_id,
              e.default_reps, e.default_sets, e.default_hold_sec
       FROM prescription_items pi
       JOIN exercises e ON e.id = pi.exercise_id
       WHERE pi.prescription_id = ?
       ORDER BY pi.sort_order ASC`,
    )
    .bind(prescriptionId)
    .all<{
      id: string;
      reps: number | null;
      sets: number | null;
      hold_sec: number | null;
      frequency: string | null;
      note: string | null;
      ex_id: string;
      name: string;
      description: string;
      steps: string;
      cautions: string;
      illustration_key: string | null;
      video_url: string | null;
      posture: 'standing' | 'sitting' | 'lying';
      contraindicated_tags: string;
      alternative_exercise_id: string | null;
      default_reps: number | null;
      default_sets: number | null;
      default_hold_sec: number | null;
    }>();

  const items: PrescriptionItem[] = itemRows.results.map((r) => ({
    id: r.id,
    reps: r.reps,
    sets: r.sets,
    holdSec: r.hold_sec,
    frequency: r.frequency,
    note: r.note,
    exercise: mapExercise({ ...r, id: r.ex_id }),
  }));

  return {
    id: row.id,
    memberId: row.member_id,
    memberName: row.member_name,
    memberCode: row.member_code,
    therapistName: row.therapist_name,
    title: row.title,
    note: row.note,
    source: row.source,
    status: row.status,
    createdAt: row.created_at,
    items,
  };
}

export async function getApprovedRiskTags(db: D1Database, memberId: string): Promise<RiskTagCode[]> {
  const rows = await db
    .prepare("SELECT tag_code FROM member_risk_tags WHERE member_id = ? AND status = 'approved'")
    .bind(memberId)
    .all<{ tag_code: RiskTagCode }>();
  return rows.results.map((r) => r.tag_code);
}
