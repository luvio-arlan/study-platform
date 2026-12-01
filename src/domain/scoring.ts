import { z } from "zod";
import {
  LONG_ITEM_IDS,
  PANAS20_ITEM_IDS,
  PANAS_NA_INDICES,
  PANAS_PA_INDICES,
  PSS10_ITEM_IDS,
  PSS10_REVERSE_INDICES,
  SCC12_FORWARD_INDICES,
  SCC12_ITEM_IDS,
  SHORT_ITEM_IDS,
  STATE_SCC4_ITEM_IDS,
  UWES9_ITEM_IDS,
  VAS2_ITEM_IDS,
  type LongItemId,
  type ShortItemId,
} from "./scales";

const likert1To5 = z
  .number({ message: "请选择有效选项（1–5 整数）" })
  .int("选项必须为整数")
  .min(1, "选项不能小于 1")
  .max(5, "选项不能大于 5");

const likert1To7 = z
  .number({ message: "请选择有效选项（1–7 整数）" })
  .int("选项必须为整数")
  .min(1, "选项不能小于 1")
  .max(7, "选项不能大于 7");

export const vasScoreSchema = z
  .number({ message: "请输入 0–100 之间的整数" })
  .refine((v) => Number.isFinite(v), "请输入有效数字")
  .int("仅接受 0–100 的整数，不可输入小数")
  .min(0, "数值不能小于 0")
  .max(100, "数值不能大于 100");

export const longAnswersSchema = z
  .object({
    scc_1: likert1To5,
    scc_2: likert1To5,
    scc_3: likert1To5,
    scc_4: likert1To5,
    scc_5: likert1To5,
    scc_6: likert1To5,
    scc_7: likert1To5,
    scc_8: likert1To5,
    scc_9: likert1To5,
    scc_10: likert1To5,
    scc_11: likert1To5,
    scc_12: likert1To5,
    pss_1: likert1To5,
    pss_2: likert1To5,
    pss_3: likert1To5,
    pss_4: likert1To5,
    pss_5: likert1To5,
    pss_6: likert1To5,
    pss_7: likert1To5,
    pss_8: likert1To5,
    pss_9: likert1To5,
    pss_10: likert1To5,
    uwes_1: likert1To7,
    uwes_2: likert1To7,
    uwes_3: likert1To7,
    uwes_4: likert1To7,
    uwes_5: likert1To7,
    uwes_6: likert1To7,
    uwes_7: likert1To7,
    uwes_8: likert1To7,
    uwes_9: likert1To7,
  })
  .strict();

export const shortAnswersSchema = z
  .object({
    panas_1: likert1To5,
    panas_2: likert1To5,
    panas_3: likert1To5,
    panas_4: likert1To5,
    panas_5: likert1To5,
    panas_6: likert1To5,
    panas_7: likert1To5,
    panas_8: likert1To5,
    panas_9: likert1To5,
    panas_10: likert1To5,
    panas_11: likert1To5,
    panas_12: likert1To5,
    panas_13: likert1To5,
    panas_14: likert1To5,
    panas_15: likert1To5,
    panas_16: likert1To5,
    panas_17: likert1To5,
    panas_18: likert1To5,
    panas_19: likert1To5,
    panas_20: likert1To5,
    vas_stress: vasScoreSchema,
    vas_anxiety: vasScoreSchema,
    state_scc_1: likert1To5,
    state_scc_2: likert1To5,
    state_scc_3: likert1To5,
    state_scc_4: likert1To5,
  })
  .strict();

export type LongAnswers = z.infer<typeof longAnswersSchema>;
export type ShortAnswers = z.infer<typeof shortAnswersSchema>;

export interface LongScores {
  sccTotal: number;
  pssTotal: number;
  uwesTotal: number;
  uwesMean: number;
}

export interface ShortScores {
  panasPA: number;
  panasNA: number;
  vasStress: number;
  vasAnxiety: number;
  stateSccTotal: number;
}

export interface ValidationIssue {
  itemId: string;
  message: string;
}

export interface ValidationResult<T> {
  success: boolean;
  data?: T;
  missingItemIds: string[];
  invalidItems: ValidationIssue[];
}

const SCC_FORWARD_SET = new Set<number>(SCC12_FORWARD_INDICES);
const PSS_REVERSE_SET = new Set<number>(PSS10_REVERSE_INDICES);
const PANAS_PA_SET = new Set<number>(PANAS_PA_INDICES);
const PANAS_NA_SET = new Set<number>(PANAS_NA_INDICES);

export function findMissingItemIds(
  requiredItemIds: readonly string[],
  answers: unknown,
): string[] {
  if (!answers || typeof answers !== "object" || Array.isArray(answers)) {
    return [...requiredItemIds];
  }
  const record = answers as Record<string, unknown>;
  const missing: string[] = [];
  for (const id of requiredItemIds) {
    const val = record[id];
    if (val === undefined || val === null || val === "") {
      missing.push(id);
    }
  }
  return missing;
}

export function findMissingLongItems(answers: unknown): LongItemId[] {
  return findMissingItemIds(LONG_ITEM_IDS, answers) as LongItemId[];
}

export function findMissingShortItems(answers: unknown): ShortItemId[] {
  return findMissingItemIds(SHORT_ITEM_IDS, answers) as ShortItemId[];
}

/**
 * Strictly parse a VAS input (number or trimmed integer string) into an integer in [0, 100].
 * Rejects decimals, whitespace-only, out-of-range, scientific notation, NaN, etc.
 */
export function parseVasIntegerInput(
  raw: unknown,
): { ok: true; value: number } | { ok: false; error: string } {
  if (typeof raw === "number") {
    if (!Number.isFinite(raw) || !Number.isInteger(raw)) {
      return { ok: false, error: "仅接受 0–100 的整数，不可输入小数" };
    }
    if (raw < 0 || raw > 100) {
      return { ok: false, error: "请输入 0–100 之间的整数" };
    }
    return { ok: true, value: raw };
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed === "") {
      return { ok: false, error: "请输入 0–100 之间的整数" };
    }
    if (!/^\d+$/.test(trimmed)) {
      return { ok: false, error: "仅接受 0–100 的整数，不可输入小数或符号" };
    }
    const parsed = Number(trimmed);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 100) {
      return { ok: false, error: "请输入 0–100 之间的整数" };
    }
    return { ok: true, value: parsed };
  }
  return { ok: false, error: "请输入 0–100 之间的整数" };
}

export function validateLongAnswers(
  answers: unknown,
): ValidationResult<LongAnswers> {
  const missingItemIds = findMissingItemIds(LONG_ITEM_IDS, answers);
  const parsed = longAnswersSchema.safeParse(answers);
  if (parsed.success) {
    return {
      success: true,
      data: parsed.data,
      missingItemIds: [],
      invalidItems: [],
    };
  }
  const missingSet = new Set(missingItemIds);
  const invalidItems: ValidationIssue[] = [];
  for (const issue of parsed.error.issues) {
    const itemId =
      issue.path.length > 0 ? String(issue.path[0]) : "_root";
    if (!missingSet.has(itemId)) {
      invalidItems.push({ itemId, message: issue.message });
    }
  }
  return {
    success: false,
    missingItemIds,
    invalidItems,
  };
}

export function validateShortAnswers(
  answers: unknown,
): ValidationResult<ShortAnswers> {
  const missingItemIds = findMissingItemIds(SHORT_ITEM_IDS, answers);
  const parsed = shortAnswersSchema.safeParse(answers);
  if (parsed.success) {
    return {
      success: true,
      data: parsed.data,
      missingItemIds: [],
      invalidItems: [],
    };
  }
  const missingSet = new Set(missingItemIds);
  const invalidItems: ValidationIssue[] = [];
  for (const issue of parsed.error.issues) {
    const itemId =
      issue.path.length > 0 ? String(issue.path[0]) : "_root";
    if (!missingSet.has(itemId)) {
      invalidItems.push({ itemId, message: issue.message });
    }
  }
  return {
    success: false,
    missingItemIds,
    invalidItems,
  };
}

/**
 * Scores the 31-item Baseline / Post-test / Follow-up questionnaire:
 * - SCC-12: items 6 & 11 forward (v), others reverse (6 - v); range 12..60
 * - PSS-10: map 1..5 -> 0..4 (m = v - 1); items 4, 5, 7, 8 reverse (4 - m), others forward (m); range 0..40
 * - UWES-9: map 1..7 -> 0..6 (v - 1); uwesTotal range 0..54, uwesMean = Number((uwesTotal / 9).toFixed(4))
 */
export function scoreLongQuestionnaire(answers: unknown): LongScores {
  const validated = longAnswersSchema.parse(answers);

  let sccTotal = 0;
  SCC12_ITEM_IDS.forEach((id, idx) => {
    const itemNumber = idx + 1;
    const raw = validated[id];
    sccTotal += SCC_FORWARD_SET.has(itemNumber) ? raw : 6 - raw;
  });

  let pssTotal = 0;
  PSS10_ITEM_IDS.forEach((id, idx) => {
    const itemNumber = idx + 1;
    const mapped = validated[id] - 1;
    pssTotal += PSS_REVERSE_SET.has(itemNumber) ? 4 - mapped : mapped;
  });

  let uwesTotal = 0;
  for (const id of UWES9_ITEM_IDS) {
    uwesTotal += validated[id] - 1;
  }
  const uwesMean = Number((uwesTotal / 9).toFixed(4));

  return {
    sccTotal,
    pssTotal,
    uwesTotal,
    uwesMean,
  };
}

/**
 * Scores the 26-item Pre / Post Session questionnaire:
 * - PANAS-20:
 *   panasPA = sum of items 1, 3, 5, 9, 10, 12, 14, 16, 17, 19 (range 10..50)
 *   panasNA = sum of items 2, 4, 6, 7, 8, 11, 13, 15, 18, 20 (range 10..50)
 * - VAS-2: raw integers vasStress, vasAnxiety (0..100)
 * - State SCC-4: all 4 items reverse scored (6 - v); range 4..20
 */
export function scoreShortQuestionnaire(answers: unknown): ShortScores {
  const validated = shortAnswersSchema.parse(answers);

  let panasPA = 0;
  let panasNA = 0;
  PANAS20_ITEM_IDS.forEach((id, idx) => {
    const itemNumber = idx + 1;
    const raw = validated[id];
    if (PANAS_PA_SET.has(itemNumber)) {
      panasPA += raw;
    } else if (PANAS_NA_SET.has(itemNumber)) {
      panasNA += raw;
    }
  });

  const vasStress = validated[VAS2_ITEM_IDS[0]];
  const vasAnxiety = validated[VAS2_ITEM_IDS[1]];

  let stateSccTotal = 0;
  for (const id of STATE_SCC4_ITEM_IDS) {
    stateSccTotal += 6 - validated[id];
  }

  return {
    panasPA,
    panasNA,
    vasStress,
    vasAnxiety,
    stateSccTotal,
  };
}
