import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { budgets } from "../../../budget.json";
import {
  UTF8_BOM,
  buildConsentCsv,
  buildConsentJson,
  buildDetailsCsv,
  buildExportJson,
  buildSummaryCsv,
  escapeCsvCell,
  type ExportConsentDataset,
  type ExportDataset,
} from "../export";
import {
  LONG_ITEMS_FLAT,
  PANAS20_ITEM_IDS,
  PSS10_ITEM_IDS,
  SCC12_ITEM_IDS,
  SHORT_ITEMS_FLAT,
  STATE_SCC4_ITEM_IDS,
  UWES9_ITEM_IDS,
} from "../scales";

function buildFullLongAnswers(vScc = 3, vPss = 2, vUwes = 5) {
  const answers: Record<string, number> = {};
  for (const id of SCC12_ITEM_IDS) answers[id] = vScc;
  for (const id of PSS10_ITEM_IDS) answers[id] = vPss;
  for (const id of UWES9_ITEM_IDS) answers[id] = vUwes;
  return answers;
}

function buildFullShortAnswers(
  vPanas = 3,
  vasStress = 40,
  vasAnxiety = 30,
  vStateScc = 2,
) {
  const answers: Record<string, number> = {};
  for (const id of PANAS20_ITEM_IDS) answers[id] = vPanas;
  answers.vas_stress = vasStress;
  answers.vas_anxiety = vasAnxiety;
  for (const id of STATE_SCC4_ITEM_IDS) answers[id] = vStateScc;
  return answers;
}

/**
 * Simple RFC 4180 CSV parser for verifying exported rows and escaped fields.
 */
function parseCsv(csvText: string): string[][] {
  const withoutBom = csvText.startsWith(UTF8_BOM)
    ? csvText.slice(1)
    : csvText;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < withoutBom.length; i++) {
    const ch = withoutBom[i];
    if (inQuotes) {
      if (ch === '"') {
        if (withoutBom[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\r" && withoutBom[i + 1] === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      i++;
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

describe("CSV escaping & export serializers", () => {
  it("escapes commas, double quotes, CR, and LF per RFC 4180", () => {
    expect(escapeCsvCell("plain")).toBe("plain");
    expect(escapeCsvCell("a,b")).toBe('"a,b"');
    expect(escapeCsvCell('he said "hi"')).toBe('"he said ""hi"""');
    expect(escapeCsvCell("line1\nline2")).toBe('"line1\nline2"');
    expect(escapeCsvCell("line1\r\nline2")).toBe('"line1\r\nline2"');
    expect(escapeCsvCell(null)).toBe("");
    expect(escapeCsvCell(undefined)).toBe("");
    expect(escapeCsvCell(false)).toBe("false");
    for (const value of ["=A1", "+A1", "-A1", "@A1", "\t1", "+1e999"]) expect(escapeCsvCell(value)).toBe(`'${value}`);
    expect(escapeCsvCell("\r1,2")).toBe('"\'\r1,2"');
    expect(escapeCsvCell("-10")).toBe("-10");
    expect(buildConsentCsv({ exportedAt: new Date(), records: [
      { participantCode: "=A1", signedAt: new Date(), consentVersion: "@old" },
    ] })).toMatch(/\r\n'=A1,[^\r\n]+,'@old\r\n/);
  });

  const sampleDataset: ExportDataset = {
    exportedAt: "2026-06-05T02:00:00Z",
    config: {
      group1Url: "https://theraissist.art:6006/#/login",
      group2Url: "https://qing.echoxai.net/login",
      anomalyThresholdMinutes: 10,
      anomalyMode: "TRANSITION_GAPS",
      group3MinWaitSeconds: 0,
    },
    batches: [
      {
        id: "batch-pilot",
        code: "PILOT",
        name: "预实验批次",
        sessionOrder: [1, 2],
        followUpOpenAt: null,
        isDefault: true,
      },
    ],
    participants: [
      {
        id: "p-1",
        code: "G1-P01",
        group: "G1",
        batchId: "batch-pilot",
        isActive: true,
        theraissistAccount: "draw_g1_01",
      },
      {
        id: "p-2",
        code: "G3-P01",
        group: "G3",
        batchId: "batch-pilot",
        isActive: true,
        theraissistAccount: null,
      },
    ],
    submissions: [
      {
        id: "sub-base-voided",
        participantId: "p-1",
        stepType: "BASELINE",
        sessionNumber: null,
        openedAt: "2026-06-01T00:50:00Z",
        submittedAt: "2026-06-01T00:55:00Z",
        answers: buildFullLongAnswers(1, 1, 1),
        isVoided: true,
        voidReason: '误操作, 含"引号"\n第二行原因',
        voidedAt: "2026-06-01T00:58:00Z",
      },
      {
        id: "sub-base-valid",
        participantId: "p-1",
        stepType: "BASELINE",
        sessionNumber: null,
        openedAt: "2026-06-01T01:00:00Z",
        submittedAt: "2026-06-01T01:05:00Z",
        answers: buildFullLongAnswers(3, 2, 5),
        isVoided: false,
        voidReason: null,
        voidedAt: null,
      },
      {
        id: "sub-s1-pre",
        participantId: "p-1",
        stepType: "SESSION_PRE",
        sessionNumber: 1,
        openedAt: "2026-06-01T01:10:00Z",
        submittedAt: "2026-06-01T01:15:00Z",
        answers: buildFullShortAnswers(3, 60, 45, 2),
        isVoided: false,
        voidReason: null,
        voidedAt: null,
      },
      {
        id: "sub-s1-post",
        participantId: "p-1",
        stepType: "SESSION_POST",
        sessionNumber: 1,
        openedAt: "2026-06-01T01:58:00Z", // 18 min = 1080s after intervention completed (01:40) -> anomaly!
        submittedAt: "2026-06-01T02:02:00Z",
        answers: buildFullShortAnswers(4, 25, 15, 1),
        isVoided: false,
        voidReason: null,
        voidedAt: null,
      },
    ],
    interventions: [
      {
        id: "int-s1",
        participantId: "p-1",
        sessionNumber: 1,
        enteredAt: "2026-06-01T01:17:00Z", // 120s after pre submitted
        externalClickedAt: "2026-06-01T01:17:30Z",
        completedAt: "2026-06-01T01:40:00Z", // 1380s duration
        isVoided: false,
        voidReason: null,
        voidedAt: null,
      },
    ],
  };

  it("builds Summary CSV with UTF-8 BOM, Shanghai timestamps, scores, intervals, anomaly & void count", () => {
    const csv = buildSummaryCsv(sampleDataset);
    expect(csv.startsWith(UTF8_BOM)).toBe(true);

    const rows = parseCsv(csv);
    expect(rows).toHaveLength(3); // header + 2 participants
    const [headers, row, secondRow] = rows;
    const isActiveIdx = headers.indexOf("isActive");
    expect(headers.slice(isActiveIdx + 1, isActiveIdx + 3)).toEqual([
      "theraissistAccount",
      "overallStatus",
    ]);
    expect(headers).not.toContain("consented");
    expect(headers).not.toContain("consentedAt_shanghai");
    expect(headers).not.toContain("consentedAt_iso");

    const byHeader = Object.fromEntries(headers.map((h, i) => [h, row[i]]));
    const secondByHeader = Object.fromEntries(
      headers.map((h, i) => [h, secondRow[i]]),
    );

    expect(byHeader.participantCode).toBe("G1-P01");
    expect(byHeader.group).toBe("G1");
    expect(byHeader.batchCode).toBe("PILOT");
    expect(byHeader.theraissistAccount).toBe("draw_g1_01");
    expect(byHeader.voidedRecordCount).toBe("1");
    expect(byHeader.hasAnyTimingAnomaly).toBe("true");

    expect(secondByHeader.participantCode).toBe("G3-P01");
    expect(secondByHeader.theraissistAccount).toBe("");
    expect(secondByHeader.totalCoreSteps).toBe("2");
    expect(secondByHeader.completedCoreSteps).toBe("0");
    expect(secondByHeader.hasAnyTimingAnomaly).toBe("false");
    expect(secondByHeader.s1_theme).toBe("");
    expect(secondByHeader.s1_pre_panasPA).toBe("");
    expect(secondByHeader.s1_isTimingAnomaly).toBe("");
    expect(secondByHeader.s2_theme).toBe("");
    expect(secondByHeader.s2_isTimingAnomaly).toBe("");

    // Baseline valid scores: SCC all 3 -> 36; PSS all 2 (m=1 -> 6*1 + 4*3 = 18); UWES all 5 -> 9*4 = 36, mean = 4
    expect(byHeader.baseline_submittedAt_shanghai).toBe("2026-06-01 09:05:00");
    expect(byHeader.baseline_submittedAt_iso).toBe("2026-06-01T09:05:00+08:00");
    expect(byHeader.baseline_sccTotal).toBe("36");
    expect(byHeader.baseline_pssTotal).toBe("18");
    expect(byHeader.baseline_uwesTotal).toBe("36");
    expect(byHeader.baseline_uwesMean).toBe("4");

    // Session 1 timings & scores
    expect(byHeader.s1_theme).toBe("画云朵");
    expect(byHeader.s1_pre_panasPA).toBe("30");
    expect(byHeader.s1_pre_vasStress).toBe("60");
    expect(byHeader.s1_pre_stateSccTotal).toBe("16"); // 4 * (6-2)
    expect(byHeader.s1_post_vasStress).toBe("25");
    expect(byHeader.s1_post_stateSccTotal).toBe("20"); // 4 * (6-1)
    expect(byHeader.s1_preSubmitToInterventionEnterSec).toBe("120");
    expect(byHeader.s1_interventionDurationSec).toBe("1380");
    expect(byHeader.s1_preSubmitToInterventionCompleteSec).toBe("1500");
    expect(byHeader.s1_interventionCompleteToPostOpenSec).toBe("1080");
    expect(byHeader.s1_isTimingAnomaly).toBe("true");
  });

  it("builds Details CSV preserving voided records, escaped special characters, and all 57 verbatim item headers", () => {
    const csv = buildDetailsCsv(sampleDataset);
    expect(csv.startsWith(UTF8_BOM)).toBe(true);

    const rows = parseCsv(csv);
    // header + 4 submissions + 1 intervention = 6 rows
    expect(rows).toHaveLength(6);
    const headers = rows[0];

    // Check every single verbatim item header exists
    for (const item of LONG_ITEMS_FLAT) {
      expect(headers).toContain(`${item.id}:${item.text}`);
    }
    for (const item of SHORT_ITEMS_FLAT) {
      expect(headers).toContain(`${item.id}:${item.text}`);
    }

    // Check voided row preserved with exact multiline/quoted voidReason unescaped back cleanly
    const voidedRow = rows.find((r) => r[1] === "sub-base-voided");
    expect(voidedRow).toBeDefined();
    const voidedObj = Object.fromEntries(
      headers.map((h, i) => [h, voidedRow![i]]),
    );
    expect(voidedObj.isVoided).toBe("true");
    expect(voidedObj.voidReason).toBe('误操作, 含"引号"\n第二行原因');
    expect(voidedObj.voidedAt_shanghai).toBe("2026-06-01 08:58:00");
    expect(voidedObj["scc_1:我对自己的看法常常会矛盾"]).toBe("1");

    // Check intervention row
    const intRow = rows.find((r) => r[1] === "int-s1");
    expect(intRow).toBeDefined();
    const intObj = Object.fromEntries(headers.map((h, i) => [h, intRow![i]]));
    expect(intObj.recordKind).toBe("INTERVENTION");
    expect(intObj.enteredAt_shanghai).toBe("2026-06-01 09:17:00");
    expect(intObj.externalClickedAt_shanghai).toBe("2026-06-01 09:17:30");
    expect(intObj.completedAt_shanghai).toBe("2026-06-01 09:40:00");
    expect(intObj.isTimingAnomaly).toBe("true");
  });

  it("builds complete JSON export including config snapshot, batches, valid & voided records, scores, and timings", () => {
    const jsonStr = buildExportJson(sampleDataset);
    const parsed = JSON.parse(jsonStr);

    expect(Object.keys(parsed).slice(0, 5)).toEqual([
      "schemaVersion",
      "exportedAtShanghai",
      "exportedAtIso",
      "fieldNotes",
      "configSnapshot",
    ]);
    expect(parsed.schemaVersion).toBe("1.0");
    expect(parsed.exportedAtShanghai).toBe("2026-06-05 10:00:00");
    expect(parsed.exportedAtIso).toBe("2026-06-05T10:00:00+08:00");
    expect(parsed.fieldNotes.rawAnswersVsScores).toContain("PSS-10");
    expect(parsed.fieldNotes.rawAnswersVsScores).toContain("1–5");
    expect(parsed.fieldNotes.rawAnswersVsScores).toContain("UWES-9");
    expect(parsed.fieldNotes.rawAnswersVsScores).toContain("1–7");
    expect(parsed.fieldNotes.rawAnswersVsScores).toContain("scores");
    expect(parsed.fieldNotes.rawAnswersVsScores).toContain("换算");
    expect(parsed.fieldNotes.interventionDurationNull).toContain("interventionDurationSec");
    expect(parsed.fieldNotes.interventionDurationNull).toContain("null");
    expect(parsed.fieldNotes.interventionDurationNull).toContain("正常业务逻辑");
    expect(parsed.fieldNotes.theraissistAccount).toContain("theraissistAccount");
    expect(parsed.fieldNotes.consent).toBe(
      "根据伦理委员会「签字同意部分不存入研究数据」要求，知情同意书电子签署记录与问卷/干预研究数据分表独立存储，不在本文件中合并；请通过管理端「知情同意签署记录（独立导出）」获取（含被试编号、签署时间、同意书版本号）。",
    );
    expect(parsed.fieldNotes.group3Flow).toContain("totalCoreSteps = 2");
    expect(parsed.fieldNotes.group3Flow).toContain("sessionTimings = []");
    expect(parsed.configSnapshot.anomalyMode).toBe("TRANSITION_GAPS");
    expect(parsed.batches).toHaveLength(1);
    expect(parsed.batches[0].group3PostTestOpenAtShanghai).toBe("");
    expect(parsed.batches[0].group3PostTestOpenAtIso).toBe("");
    expect(parsed.participants).toHaveLength(2);
    expect(parsed.participants[0].theraissistAccount).toBe("draw_g1_01");
    expect("consent" in parsed.participants[0]).toBe(false);
    expect(parsed.participants[0].submissions).toHaveLength(4);
    expect(parsed.participants[0].interventions).toHaveLength(1);
    expect(parsed.participants[0].hasAnyTimingAnomaly).toBe(true);
    expect(parsed.participants[0].sessionTimings[0].timing.isAnomaly).toBe(
      true,
    );
    expect(parsed.participants[1].theraissistAccount).toBeNull();
    expect(parsed.participants[1].totalCoreSteps).toBe(2);
    expect(parsed.participants[1].sessionTimings).toEqual([]);
    expect(parsed.participants[1].hasAnyTimingAnomaly).toBe(false);
    expect("consent" in parsed.participants[1]).toBe(false);
  });

  it("exports G3 participants with baseline/post-test scores, batch post-test open time, empty session cells, and no anomaly", () => {
    const g3Dataset: ExportDataset = {
      ...sampleDataset,
      batches: [
        {
          ...sampleDataset.batches[0],
          group3PostTestOpenAt: "2026-06-04T00:00:00Z",
        },
      ],
      participants: [sampleDataset.participants[1]],
      submissions: [
        {
          id: "g3-base",
          participantId: "p-2",
          stepType: "BASELINE",
          sessionNumber: null,
          openedAt: "2026-06-01T01:00:00Z",
          submittedAt: "2026-06-01T01:05:00Z",
          answers: buildFullLongAnswers(3, 2, 5),
          isVoided: false,
          voidReason: null,
          voidedAt: null,
        },
        {
          id: "g3-post",
          participantId: "p-2",
          stepType: "POST_TEST",
          sessionNumber: null,
          openedAt: "2026-06-04T01:00:00Z",
          submittedAt: "2026-06-04T01:08:00Z",
          answers: buildFullLongAnswers(4, 2, 6),
          isVoided: false,
          voidReason: null,
          voidedAt: null,
        },
      ],
      interventions: [],
    };

    const [headers, row] = parseCsv(buildSummaryCsv(g3Dataset));
    const byHeader = Object.fromEntries(headers.map((h, i) => [h, row[i]]));
    expect(byHeader.participantCode).toBe("G3-P01");
    expect(byHeader.totalCoreSteps).toBe("2");
    expect(byHeader.completedCoreSteps).toBe("2");
    expect(byHeader.overallStatus).toBe("POST_TEST_COMPLETED");
    expect(byHeader.hasAnyTimingAnomaly).toBe("false");
    expect(byHeader.s1_theme).toBe("");
    expect(byHeader.s1_isTimingAnomaly).toBe("");
    expect(byHeader.s2_theme).toBe("");
    expect(byHeader.s2_isTimingAnomaly).toBe("");
    expect(byHeader.baseline_sccTotal).toBe("36");
    expect(byHeader.postTest_uwesMean).toBe("5");

    const parsed = JSON.parse(buildExportJson(g3Dataset));
    expect(parsed.batches[0].group3PostTestOpenAtShanghai).toBe("2026-06-04 08:00:00");
    expect(parsed.batches[0].group3PostTestOpenAtIso).toBe("2026-06-04T08:00:00+08:00");
    expect(parsed.participants[0].totalCoreSteps).toBe(2);
    expect(parsed.participants[0].completedCoreSteps).toBe(2);
    expect(parsed.participants[0].sessionTimings).toEqual([]);
    expect(parsed.participants[0].hasAnyTimingAnomaly).toBe(false);
  });

  it("builds independent consent CSV and JSON exports strictly separated from research data", () => {
    const consentDataset: ExportConsentDataset = {
      exportedAt: "2026-12-02T04:00:00Z",
      records: [
        {
          participantCode: "G1-P01",
          consentVersion: "线上签署版 2026-12-02",
          signedAt: "2026-12-02T01:30:15Z",
        },
        {
          participantCode: "G2-P02",
          consentVersion: "线上签署版 2026-12-02",
          signedAt: "2026-12-02T02:05:00Z",
        },
      ],
    };

    const csv = buildConsentCsv(consentDataset);
    expect(csv.startsWith(UTF8_BOM)).toBe(true);
    const rows = parseCsv(csv);
    expect(rows).toEqual([
      [
        "participantCode",
        "signedAt_shanghai",
        "signedAt_iso",
        "consentVersion",
      ],
      [
        "G1-P01",
        "2026-12-02 09:30:15",
        "2026-12-02T09:30:15+08:00",
        "线上签署版 2026-12-02",
      ],
      [
        "G2-P02",
        "2026-12-02 10:05:00",
        "2026-12-02T10:05:00+08:00",
        "线上签署版 2026-12-02",
      ],
    ]);

    const parsed = JSON.parse(buildConsentJson(consentDataset));
    expect(parsed).toEqual({
      schemaVersion: "1.0",
      exportedAtShanghai: "2026-12-02 12:00:00",
      exportedAtIso: "2026-12-02T12:00:00+08:00",
      note: "本文件仅包含被试知情同意书电子签署记录（被试编号、服务端签署时间、同意书版本号），按伦理委员会要求与问卷及干预研究数据完全分开存储和导出。",
      totalRecords: 2,
      records: [
        {
          participantCode: "G1-P01",
          signedAtShanghai: "2026-12-02 09:30:15",
          signedAtIso: "2026-12-02T09:30:15+08:00",
          consentVersion: "线上签署版 2026-12-02",
        },
        {
          participantCode: "G2-P02",
          signedAtShanghai: "2026-12-02 10:05:00",
          signedAtIso: "2026-12-02T10:05:00+08:00",
          consentVersion: "线上签署版 2026-12-02",
        },
      ],
    });
  });

  it("preserves export bytes, row counts and participant order within the 300-participant budgets", () => {
    const sessionOrder = [1, 2, 3, 4];
    const participants = Array.from({ length: 300 }, (_, index) => {
      const number = String(index + 1).padStart(3, "0");
      return { ...sampleDataset.participants[0], id: `p-${number}`, code: `G1-P${number}` };
    });
    const submissionTemplates = [
      ...sampleDataset.submissions.slice(0, 2),
      ...sessionOrder.flatMap((sessionNumber) => sampleDataset.submissions.slice(2).map((record) => ({
        ...record, id: `${record.id}-${sessionNumber}`, sessionNumber,
      }))),
    ];
    const interventionTemplates = [
      ...sessionOrder.map((sessionNumber) => ({
        ...sampleDataset.interventions[0], id: `int-${sessionNumber}`, sessionNumber,
      })),
      {
        ...sampleDataset.interventions[0], id: "int-voided", isVoided: true,
        voidReason: "重试", voidedAt: "2026-06-01T01:45:00Z",
      },
    ];
    const dataset: ExportDataset = {
      ...sampleDataset,
      batches: [{ ...sampleDataset.batches[0], sessionOrder }],
      participants,
      submissions: submissionTemplates.flatMap((record) => participants.map(({ id }) => ({
        ...record, id: `${id}-${record.id}`, participantId: id,
      }))),
      interventions: interventionTemplates.flatMap((record) => participants.map(({ id }) => ({
        ...record, id: `${id}-${record.id}`, participantId: id,
      }))),
    };

    function withinBudget(build: (data: ExportDataset) => string, limitMs: number) {
      const start = performance.now();
      const output = build(dataset);
      expect(performance.now() - start, build.name).toBeLessThanOrEqual(limitMs);
      return output;
    }

    const summary = withinBudget(buildSummaryCsv, budgets.exportSummaryCsv300ParticipantsMs);
    const details = withinBudget(buildDetailsCsv, budgets.exportDetailsCsv300ParticipantsMs);
    const json = withinBudget(buildExportJson, budgets.exportJson300ParticipantsMs);

    const [summaryHeader, ...summaryRows] = parseCsv(summary);
    const [, ...detailRows] = parseCsv(details);
    const parsed: { participants: { code: string; submissions: unknown[]; interventions: unknown[] }[] } = JSON.parse(json);
    const codes = participants.map(({ code }) => code);
    expect(summaryRows).toHaveLength(300);
    expect(detailRows).toHaveLength(4500);
    expect(parsed.participants).toHaveLength(300);
    expect(summaryRows.map((row) => row[0])).toEqual(codes);
    expect(detailRows.map((row) => row[2])).toEqual(codes.flatMap((code) => Array<string>(15).fill(code)));
    expect(parsed.participants.map(({ code }) => code)).toEqual(codes);
    expect(parsed.participants.every(({ submissions, interventions }) =>
      submissions.length === 10 && interventions.length === 5)).toBe(true);
    const voidedColumn = summaryHeader.indexOf("voidedRecordCount");
    expect(summaryRows.every((row) => row[voidedColumn] === "2")).toBe(true);

    // Golden digests updated after adding fieldNotes.group3Flow and batch group3PostTestOpenAt fields to JSON export.
    const sha256 = (output: string) => createHash("sha256").update(output).digest("hex");
    expect({ summary: sha256(summary), details: sha256(details), json: sha256(json) }).toEqual({
      summary: "9b982f3cec54d48d0bfba397538c059f9f32951e5677520a1138a3481d3703bf",
      details: "30157cca885cb1c01cf802fcdc2cf6d951845c9a28b1113c3124a779e0650f42",
      json: "8988b13d26784e9803d90980fd636b752aab28af54303bf3d721c40804e758f6",
    });
  });
});
