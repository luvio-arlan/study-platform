import { describe, expect, it } from "vitest";
import {
  PANAS20_ITEM_IDS,
  PANAS_NA_INDICES,
  PANAS_PA_INDICES,
  PSS10_ITEM_IDS,
  PSS10_REVERSE_INDICES,
  SCC12_FORWARD_INDICES,
  SCC12_ITEM_IDS,
  STATE_SCC4_ITEM_IDS,
  UWES9_ITEM_IDS,
} from "../scales";
import {
  findMissingLongItems,
  findMissingShortItems,
  parseVasIntegerInput,
  scoreLongQuestionnaire,
  scoreShortQuestionnaire,
  validateLongAnswers,
  validateShortAnswers,
  type LongAnswers,
  type ShortAnswers,
} from "../scoring";

function makeLongAnswers(
  sccVal: number,
  pssVal: number,
  uwesVal: number,
  overrides: Partial<LongAnswers> = {},
): LongAnswers {
  const result: Record<string, number> = {};
  for (const id of SCC12_ITEM_IDS) result[id] = sccVal;
  for (const id of PSS10_ITEM_IDS) result[id] = pssVal;
  for (const id of UWES9_ITEM_IDS) result[id] = uwesVal;
  return { ...(result as LongAnswers), ...overrides };
}

function makeShortAnswers(
  panasVal: number,
  vasStress: number,
  vasAnxiety: number,
  stateSccVal: number,
  overrides: Partial<ShortAnswers> = {},
): ShortAnswers {
  const result: Record<string, number> = {};
  for (const id of PANAS20_ITEM_IDS) result[id] = panasVal;
  result.vas_stress = vasStress;
  result.vas_anxiety = vasAnxiety;
  for (const id of STATE_SCC4_ITEM_IDS) result[id] = stateSccVal;
  return { ...(result as ShortAnswers), ...overrides };
}

describe("scoreLongQuestionnaire (SCC-12, PSS-10, UWES-9)", () => {
  it("computes minimum possible scores across all 3 scales", () => {
    // SCC-12 min = 12: forward items (6, 11) = 1; reverse items (others) = 5 -> 6-5 = 1
    // PSS-10 min = 0: reverse items (4, 5, 7, 8) = 5 (m=4 -> 4-4=0); forward items = 1 (m=0)
    // UWES-9 min = 0: all items = 1 -> 1-1 = 0
    const overrides: Partial<LongAnswers> = {};
    for (const idx of SCC12_FORWARD_INDICES) {
      overrides[`scc_${idx}` as keyof LongAnswers] = 1;
    }
    for (const idx of PSS10_REVERSE_INDICES) {
      overrides[`pss_${idx}` as keyof LongAnswers] = 5;
    }
    const answers = makeLongAnswers(5, 1, 1, overrides);
    const scores = scoreLongQuestionnaire(answers);

    expect(scores).toEqual({
      sccTotal: 12,
      pssTotal: 0,
      uwesTotal: 0,
      uwesMean: 0,
    });
  });

  it("computes maximum possible scores across all 3 scales", () => {
    // SCC-12 max = 60: forward items (6, 11) = 5; reverse items = 1 -> 6-1 = 5
    // PSS-10 max = 40: reverse items (4, 5, 7, 8) = 1 (m=0 -> 4-0=4); forward items = 5 (m=4)
    // UWES-9 max = 54: all items = 7 -> 7-1 = 6; mean = 6
    const overrides: Partial<LongAnswers> = {};
    for (const idx of SCC12_FORWARD_INDICES) {
      overrides[`scc_${idx}` as keyof LongAnswers] = 5;
    }
    for (const idx of PSS10_REVERSE_INDICES) {
      overrides[`pss_${idx}` as keyof LongAnswers] = 1;
    }
    const answers = makeLongAnswers(1, 5, 7, overrides);
    const scores = scoreLongQuestionnaire(answers);

    expect(scores).toEqual({
      sccTotal: 60,
      pssTotal: 40,
      uwesTotal: 54,
      uwesMean: 6,
    });
  });

  it("handles uniform values and verifies exact reverse-item formulas", () => {
    // All 1s:
    // SCC: 2 forward * 1 + 10 reverse * (6-1=5) = 2 + 50 = 52
    // PSS: 6 forward * (1-1=0) + 4 reverse * (4-0=4) = 0 + 16 = 16
    // UWES: 9 * 0 = 0
    expect(scoreLongQuestionnaire(makeLongAnswers(1, 1, 1))).toEqual({
      sccTotal: 52,
      pssTotal: 16,
      uwesTotal: 0,
      uwesMean: 0,
    });

    // All 5s (and UWES 4s -> 3 each -> total 27, mean 3):
    // SCC: 2 forward * 5 + 10 reverse * 1 = 20
    // PSS: 6 forward * 4 + 4 reverse * 0 = 24
    expect(scoreLongQuestionnaire(makeLongAnswers(5, 5, 4))).toEqual({
      sccTotal: 20,
      pssTotal: 24,
      uwesTotal: 27,
      uwesMean: 3,
    });
  });

  it("handles mixed answers and rounds uwesMean to 4 decimals", () => {
    const answers: LongAnswers = {
      // SCC-12: forward (6, 11), reverse (rest)
      scc_1: 2, // 4
      scc_2: 4, // 2
      scc_3: 3, // 3
      scc_4: 1, // 5
      scc_5: 5, // 1
      scc_6: 4, // forward -> 4
      scc_7: 2, // 4
      scc_8: 3, // 3
      scc_9: 5, // 1
      scc_10: 2, // 4
      scc_11: 5, // forward -> 5
      scc_12: 4, // 2
      // sum = 4+2+3+5+1+4+4+3+1+4+5+2 = 38

      // PSS-10: m=v-1; reverse (4,5,7,8): 4-m
      pss_1: 2, // 1
      pss_2: 4, // 3
      pss_3: 5, // 4
      pss_4: 2, // m=1 -> 3
      pss_5: 3, // m=2 -> 2
      pss_6: 1, // 0
      pss_7: 5, // m=4 -> 0
      pss_8: 1, // m=0 -> 4
      pss_9: 3, // 2
      pss_10: 4, // 3
      // sum = 1+3+4+3+2+0+0+4+2+3 = 22

      // UWES-9: v-1
      uwes_1: 2, // 1
      uwes_2: 3, // 2
      uwes_3: 4, // 3
      uwes_4: 5, // 4
      uwes_5: 6, // 5
      uwes_6: 7, // 6
      uwes_7: 1, // 0
      uwes_8: 2, // 1
      uwes_9: 2, // 1
      // sum = 1+2+3+4+5+6+0+1+1 = 23 -> 23/9 = 2.555555... -> 2.5556
    };

    expect(scoreLongQuestionnaire(answers)).toEqual({
      sccTotal: 38,
      pssTotal: 22,
      uwesTotal: 23,
      uwesMean: 2.5556,
    });
  });

  it("detects missing items and rejects out-of-range / non-integer values strictly", () => {
    const incomplete: Record<string, unknown> = makeLongAnswers(3, 3, 4);
    delete incomplete.scc_6;
    delete incomplete.pss_10;
    incomplete.uwes_1 = null;

    expect(findMissingLongItems(incomplete)).toEqual([
      "scc_6",
      "pss_10",
      "uwes_1",
    ]);

    const res = validateLongAnswers(incomplete);
    expect(res.success).toBe(false);
    expect(res.missingItemIds).toEqual(["scc_6", "pss_10", "uwes_1"]);

    const invalid = {
      ...makeLongAnswers(3, 3, 4),
      scc_1: 6,
      pss_2: 0,
      uwes_3: 8,
      uwes_4: 2.5,
    };
    const invalidRes = validateLongAnswers(invalid);
    expect(invalidRes.success).toBe(false);
    expect(invalidRes.missingItemIds).toEqual([]);
    expect(invalidRes.invalidItems.map((i) => i.itemId)).toEqual([
      "scc_1",
      "pss_2",
      "uwes_3",
      "uwes_4",
    ]);
    expect(() => scoreLongQuestionnaire(invalid)).toThrow();
  });
});

describe("scoreShortQuestionnaire (PANAS-20, VAS-2, State SCC-4)", () => {
  it("computes minimum and maximum scores accurately", () => {
    // Min: PANAS all 1 -> PA=10, NA=10; VAS 0, 0; State SCC all 5 -> 4*(6-5)=4
    expect(scoreShortQuestionnaire(makeShortAnswers(1, 0, 0, 5))).toEqual({
      panasPA: 10,
      panasNA: 10,
      vasStress: 0,
      vasAnxiety: 0,
      stateSccTotal: 4,
    });

    // Max: PANAS all 5 -> PA=50, NA=50; VAS 100, 100; State SCC all 1 -> 4*(6-1)=20
    expect(scoreShortQuestionnaire(makeShortAnswers(5, 100, 100, 1))).toEqual({
      panasPA: 50,
      panasNA: 50,
      vasStress: 100,
      vasAnxiety: 100,
      stateSccTotal: 20,
    });
  });

  it("separates PA and NA item indices accurately", () => {
    const overrides: Partial<ShortAnswers> = {};
    for (const idx of PANAS_PA_INDICES) {
      overrides[`panas_${idx}` as keyof ShortAnswers] = 5;
    }
    for (const idx of PANAS_NA_INDICES) {
      overrides[`panas_${idx}` as keyof ShortAnswers] = 2;
    }
    const answers = makeShortAnswers(3, 42, 77, 3, {
      ...overrides,
      state_scc_1: 1, // 5
      state_scc_2: 2, // 4
      state_scc_3: 4, // 2
      state_scc_4: 5, // 1
      // stateSccTotal = 12
    });

    expect(scoreShortQuestionnaire(answers)).toEqual({
      panasPA: 50,
      panasNA: 20,
      vasStress: 42,
      vasAnxiety: 77,
      stateSccTotal: 12,
    });
  });

  it("strictly validates VAS 0-100 integers (rejecting decimals, negative, >100, strings, NaN)", () => {
    expect(parseVasIntegerInput(0)).toEqual({ ok: true, value: 0 });
    expect(parseVasIntegerInput(100)).toEqual({ ok: true, value: 100 });
    expect(parseVasIntegerInput("55")).toEqual({ ok: true, value: 55 });
    expect(parseVasIntegerInput(" 0 ")).toEqual({ ok: true, value: 0 });

    expect(parseVasIntegerInput(-1).ok).toBe(false);
    expect(parseVasIntegerInput(101).ok).toBe(false);
    expect(parseVasIntegerInput(50.5).ok).toBe(false);
    expect(parseVasIntegerInput(Number.NaN).ok).toBe(false);
    expect(parseVasIntegerInput(Number.POSITIVE_INFINITY).ok).toBe(false);
    expect(parseVasIntegerInput("50.5").ok).toBe(false);
    expect(parseVasIntegerInput("-5").ok).toBe(false);
    expect(parseVasIntegerInput("101").ok).toBe(false);
    expect(parseVasIntegerInput("1e2").ok).toBe(false);
    expect(parseVasIntegerInput("").ok).toBe(false);
    expect(parseVasIntegerInput("   ").ok).toBe(false);

    // Schema validation checks
    const badDecimal = makeShortAnswers(3, 50.5, 20, 3);
    expect(validateShortAnswers(badDecimal).success).toBe(false);
    expect(() => scoreShortQuestionnaire(badDecimal)).toThrow();

    const badNeg = makeShortAnswers(3, -1, 20, 3);
    expect(validateShortAnswers(badNeg).success).toBe(false);

    const badOver = makeShortAnswers(3, 50, 101, 3);
    expect(validateShortAnswers(badOver).success).toBe(false);

    const missingVas: Record<string, unknown> = makeShortAnswers(3, 50, 20, 3);
    delete missingVas.vas_anxiety;
    delete missingVas.panas_20;
    expect(findMissingShortItems(missingVas)).toEqual([
      "panas_20",
      "vas_anxiety",
    ]);
  });
});
