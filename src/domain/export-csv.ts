import {
  ALL_SESSION_NUMBERS,
  LONG_ITEMS_FLAT,
  SHORT_ITEMS_FLAT,
  getSessionTheme,
} from "./scales";
import {
  computeParticipantProgress,
  computeSessionTiming,
  formatShanghaiIso,
  formatShanghaiTime,
  type ParticipantOverallStatus,
  type SessionTimingResult,
  type TimingConfig,
} from "./state-machine";
import {
  countVoided,
  groupByParticipantId,
  isLongStep,
  latestActiveIntervention,
  latestActiveSubmission,
  latestActiveSubmissionOrDraft,
  resolveLongScores,
  resolveShortScores,
} from "./export-records";
import type { ExportDataset } from "./export-types";

export const UTF8_BOM = "\uFEFF";

/**
 * Escapes a single value according to RFC 4180 CSV rules.
 * Neutralizes spreadsheet formulas before quoting special characters.
 */
export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }
  let str = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(value) &&
    !(value.trim() === value && Number.isFinite(Number(value)))) {
    str = `'${value}`;
  }
  if (
    str.includes(",") ||
    str.includes('"') ||
    str.includes("\r") ||
    str.includes("\n")
  ) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvRow(cells: readonly unknown[]): string {
  return cells.map(escapeCsvCell).join(",");
}

export function buildCsvDocument(
  headers: readonly string[],
  rows: readonly (readonly unknown[])[],
): string {
  const lines = [buildCsvRow(headers), ...rows.map(buildCsvRow)];
  return `${UTF8_BOM}${lines.join("\r\n")}\r\n`;
}

function collectUnionSessionNumbers(dataset: ExportDataset): number[] {
  const seen = new Set<number>();
  for (const batch of dataset.batches) {
    for (const s of batch.sessionOrder) {
      seen.add(s);
    }
  }
  if (seen.size === 0) {
    return [...ALL_SESSION_NUMBERS];
  }
  return [...seen].sort((a, b) => a - b);
}

const OVERALL_STATUS_LABELS: Readonly<Record<ParticipantOverallStatus, string>> =
  {
    NOT_STARTED: "未开始",
    IN_PROGRESS: "进行中",
    POST_TEST_COMPLETED: "已完成主流程",
    FOLLOW_UP_OPEN: "待随访",
    ALL_COMPLETED: "全部完成",
  };

/**
 * Builds the UTF-8 BOM Summary CSV (one row per participant).
 * Includes participant identity, batch, status, baseline/post/follow-up times & scores,
 * and for each configured session: pre/intervention/post Shanghai timestamps, scores,
 * interval seconds, anomaly flags, and voided record count.
 */
export function buildSummaryCsv(dataset: ExportDataset): string {
  const batchById = new Map(dataset.batches.map((b) => [b.id, b]));
  const sessionNumbers = collectUnionSessionNumbers(dataset);
  const timingConfig: TimingConfig = {
    anomalyThresholdMinutes: dataset.config.anomalyThresholdMinutes,
    anomalyMode: dataset.config.anomalyMode,
    group3MinWaitSeconds: dataset.config.group3MinWaitSeconds,
  };

  const headers: string[] = [
    "participantCode",
    "group",
    "batchCode",
    "batchName",
    "isActive",
    "theraissistAccount",
    "overallStatus",
    "overallStatusLabel",
    "completedCoreSteps",
    "totalCoreSteps",
    "hasAnyTimingAnomaly",
    "voidedRecordCount",
    // Baseline
    "baseline_openedAt_shanghai",
    "baseline_openedAt_iso",
    "baseline_submittedAt_shanghai",
    "baseline_submittedAt_iso",
    "baseline_sccTotal",
    "baseline_pssTotal",
    "baseline_uwesTotal",
    "baseline_uwesMean",
  ];

  for (const s of sessionNumbers) {
    const prefix = `s${s}`;
    headers.push(
      `${prefix}_theme`,
      `${prefix}_pre_openedAt_shanghai`,
      `${prefix}_pre_submittedAt_shanghai`,
      `${prefix}_pre_submittedAt_iso`,
      `${prefix}_pre_panasPA`,
      `${prefix}_pre_panasNA`,
      `${prefix}_pre_vasStress`,
      `${prefix}_pre_vasAnxiety`,
      `${prefix}_pre_stateSccTotal`,
      `${prefix}_int_enteredAt_shanghai`,
      `${prefix}_int_externalClickedAt_shanghai`,
      `${prefix}_int_completedAt_shanghai`,
      `${prefix}_int_completedAt_iso`,
      `${prefix}_post_openedAt_shanghai`,
      `${prefix}_post_submittedAt_shanghai`,
      `${prefix}_post_submittedAt_iso`,
      `${prefix}_post_panasPA`,
      `${prefix}_post_panasNA`,
      `${prefix}_post_vasStress`,
      `${prefix}_post_vasAnxiety`,
      `${prefix}_post_stateSccTotal`,
      `${prefix}_preSubmitToInterventionEnterSec`,
      `${prefix}_interventionDurationSec`,
      `${prefix}_preSubmitToInterventionCompleteSec`,
      `${prefix}_interventionCompleteToPostOpenSec`,
      `${prefix}_isTimingAnomaly`,
    );
  }

  headers.push(
    // Post-test
    "postTest_openedAt_shanghai",
    "postTest_openedAt_iso",
    "postTest_submittedAt_shanghai",
    "postTest_submittedAt_iso",
    "postTest_sccTotal",
    "postTest_pssTotal",
    "postTest_uwesTotal",
    "postTest_uwesMean",
    // Follow-up
    "followUp_openedAt_shanghai",
    "followUp_openedAt_iso",
    "followUp_submittedAt_shanghai",
    "followUp_submittedAt_iso",
    "followUp_sccTotal",
    "followUp_pssTotal",
    "followUp_uwesTotal",
    "followUp_uwesMean",
  );

  const rows: unknown[][] = [];
  const submissionsByParticipant = groupByParticipantId(dataset.submissions);
  const interventionsByParticipant = groupByParticipantId(dataset.interventions);

  for (const participant of dataset.participants) {
    const batch = batchById.get(participant.batchId);
    const batchSessionOrder = batch?.sessionOrder ?? [];
    const pSubs = submissionsByParticipant.get(participant.id) ?? [];
    const pInts = interventionsByParticipant.get(participant.id) ?? [];

    const progress = computeParticipantProgress({
      batchSessionOrder,
      followUpOpenAt: batch?.followUpOpenAt ?? null,
      group3PostTestOpenAt: batch?.group3PostTestOpenAt ?? null,
      dailyUnlockEnabled: batch?.dailyUnlockEnabled ?? false,
      now: dataset.exportedAt,
      submissions: pSubs,
      interventions: pInts,
      group: participant.group,
      config: timingConfig,
    });

    const voidedCount = countVoided(pSubs) + countVoided(pInts);

    const baseline = latestActiveSubmission(pSubs, "BASELINE", null);
    const baselineScores = resolveLongScores(baseline);
    const postTest = latestActiveSubmission(pSubs, "POST_TEST", null);
    const postTestScores = resolveLongScores(postTest);
    const followUp = latestActiveSubmission(pSubs, "FOLLOW_UP", null);
    const followUpScores = resolveLongScores(followUp);

    const row: unknown[] = [
      participant.code,
      participant.group,
      batch?.code ?? "",
      batch?.name ?? "",
      participant.isActive,
      participant.theraissistAccount ?? "",
      progress.overallStatus,
      OVERALL_STATUS_LABELS[progress.overallStatus],
      progress.completedCoreSteps,
      progress.totalCoreSteps,
      progress.hasAnyTimingAnomaly,
      voidedCount,
      formatShanghaiTime(baseline?.openedAt),
      formatShanghaiIso(baseline?.openedAt),
      formatShanghaiTime(baseline?.submittedAt),
      formatShanghaiIso(baseline?.submittedAt),
      baselineScores.sccTotal ?? "",
      baselineScores.pssTotal ?? "",
      baselineScores.uwesTotal ?? "",
      baselineScores.uwesMean ?? "",
    ];

    for (const s of sessionNumbers) {
      if (participant.group === "G3") {
        row.push(
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
        );
        continue;
      }

      const inBatch = batchSessionOrder.includes(s);
      if (!inBatch) {
        row.push(
          getSessionTheme(s),
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
        );
        continue;
      }

      const pre = latestActiveSubmission(pSubs, "SESSION_PRE", s);
      const preScores = resolveShortScores(pre);
      const intervention = latestActiveIntervention(pInts, s);
      const post = latestActiveSubmission(pSubs, "SESSION_POST", s);
      const postOrDraft = latestActiveSubmissionOrDraft(
        pSubs,
        "SESSION_POST",
        s,
      );
      const postScores = resolveShortScores(post);
      const timing = computeSessionTiming(
        pre,
        intervention,
        postOrDraft,
        timingConfig,
      );

      row.push(
        getSessionTheme(s),
        formatShanghaiTime(pre?.openedAt),
        formatShanghaiTime(pre?.submittedAt),
        formatShanghaiIso(pre?.submittedAt),
        preScores.panasPA ?? "",
        preScores.panasNA ?? "",
        preScores.vasStress ?? "",
        preScores.vasAnxiety ?? "",
        preScores.stateSccTotal ?? "",
        formatShanghaiTime(intervention?.enteredAt),
        formatShanghaiTime(intervention?.externalClickedAt),
        formatShanghaiTime(intervention?.completedAt),
        formatShanghaiIso(intervention?.completedAt),
        formatShanghaiTime(postOrDraft?.openedAt),
        formatShanghaiTime(post?.submittedAt),
        formatShanghaiIso(post?.submittedAt),
        postScores.panasPA ?? "",
        postScores.panasNA ?? "",
        postScores.vasStress ?? "",
        postScores.vasAnxiety ?? "",
        postScores.stateSccTotal ?? "",
        timing.preSubmitToInterventionEnterSec ?? "",
        timing.interventionDurationSec ?? "",
        timing.preSubmitToInterventionCompleteSec ?? "",
        timing.interventionCompleteToPostOpenSec ?? "",
        timing.isAnomaly,
      );
    }

    row.push(
      formatShanghaiTime(postTest?.openedAt),
      formatShanghaiIso(postTest?.openedAt),
      formatShanghaiTime(postTest?.submittedAt),
      formatShanghaiIso(postTest?.submittedAt),
      postTestScores.sccTotal ?? "",
      postTestScores.pssTotal ?? "",
      postTestScores.uwesTotal ?? "",
      postTestScores.uwesMean ?? "",
      formatShanghaiTime(followUp?.openedAt),
      formatShanghaiIso(followUp?.openedAt),
      formatShanghaiTime(followUp?.submittedAt),
      formatShanghaiIso(followUp?.submittedAt),
      followUpScores.sccTotal ?? "",
      followUpScores.pssTotal ?? "",
      followUpScores.uwesTotal ?? "",
      followUpScores.uwesMean ?? "",
    );

    rows.push(row);
  }

  return buildCsvDocument(headers, rows);
}

/**
 * Builds verbatim column headers for every questionnaire item:
 * e.g. `scc_1:我对自己的看法常常会矛盾` so analysts can verify exact item wording in CSV.
 */
export function getVerbatimItemColumnHeaders(): {
  longColumns: readonly { id: string; header: string }[];
  shortColumns: readonly { id: string; header: string }[];
} {
  return {
    longColumns: LONG_ITEMS_FLAT.map((item) => ({
      id: item.id,
      header: `${item.id}:${item.text}`,
    })),
    shortColumns: SHORT_ITEMS_FLAT.map((item) => ({
      id: item.id,
      header: `${item.id}:${item.text}`,
    })),
  };
}

/**
 * Builds the UTF-8 BOM Submission & Intervention Details CSV.
 * One row per questionnaire submission or intervention record (including voided records),
 * containing void flags/reasons/timestamps, Shanghai + ISO timestamps, interval seconds,
 * anomaly flags, computed scores, and all 57 verbatim item columns (31 long + 26 short).
 */
export function buildDetailsCsv(dataset: ExportDataset): string {
  const batchById = new Map(dataset.batches.map((b) => [b.id, b]));
  const participantById = new Map(dataset.participants.map((p) => [p.id, p]));
  const { longColumns, shortColumns } = getVerbatimItemColumnHeaders();
  const timingConfig: TimingConfig = {
    anomalyThresholdMinutes: dataset.config.anomalyThresholdMinutes,
    anomalyMode: dataset.config.anomalyMode,
    group3MinWaitSeconds: dataset.config.group3MinWaitSeconds,
  };

  // Precompute active session timing per (participantId, sessionNumber) for annotation
  const sessionTimingMap = new Map<string, SessionTimingResult>();
  const submissionsByParticipant = groupByParticipantId(dataset.submissions);
  const interventionsByParticipant = groupByParticipantId(dataset.interventions);
  for (const participant of dataset.participants) {
    const pSubs = submissionsByParticipant.get(participant.id) ?? [];
    const pInts = interventionsByParticipant.get(participant.id) ?? [];
    const sessionSet = new Set<number>();
    for (const s of pSubs) {
      if (s.sessionNumber !== null) sessionSet.add(s.sessionNumber);
    }
    for (const i of pInts) {
      sessionSet.add(i.sessionNumber);
    }
    for (const sn of sessionSet) {
      const pre = latestActiveSubmission(pSubs, "SESSION_PRE", sn);
      const intervention = latestActiveIntervention(pInts, sn);
      const post = latestActiveSubmissionOrDraft(pSubs, "SESSION_POST", sn);
      sessionTimingMap.set(
        `${participant.id}:${sn}`,
        computeSessionTiming(pre, intervention, post, timingConfig),
      );
    }
  }

  const headers: string[] = [
    "recordKind",
    "recordId",
    "participantCode",
    "group",
    "batchCode",
    "batchName",
    "stepType",
    "sessionNumber",
    "sessionTheme",
    "isVoided",
    "voidReason",
    "voidedAt_shanghai",
    "voidedAt_iso",
    "openedAt_shanghai",
    "openedAt_iso",
    "submittedAt_shanghai",
    "submittedAt_iso",
    "enteredAt_shanghai",
    "enteredAt_iso",
    "externalClickedAt_shanghai",
    "externalClickedAt_iso",
    "completedAt_shanghai",
    "completedAt_iso",
    "preSubmitToInterventionEnterSec",
    "interventionDurationSec",
    "preSubmitToInterventionCompleteSec",
    "interventionCompleteToPostOpenSec",
    "isTimingAnomaly",
    "anomalyMode",
    // Computed scores
    "sccTotal",
    "pssTotal",
    "uwesTotal",
    "uwesMean",
    "panasPA",
    "panasNA",
    "vasStress",
    "vasAnxiety",
    "stateSccTotal",
    // Verbatim item columns
    ...longColumns.map((c) => c.header),
    ...shortColumns.map((c) => c.header),
  ];

  interface SortableRow {
    sortKey: string;
    timestampMs: number;
    cells: unknown[];
  }

  const sortableRows: SortableRow[] = [];

  for (const sub of dataset.submissions) {
    const participant = participantById.get(sub.participantId);
    const batch = participant ? batchById.get(participant.batchId) : undefined;
    const timing =
      !sub.isVoided && sub.sessionNumber !== null
        ? sessionTimingMap.get(`${sub.participantId}:${sub.sessionNumber}`)
        : undefined;

    const longScores = isLongStep(sub.stepType)
      ? resolveLongScores(sub)
      : {};
    const shortScores = !isLongStep(sub.stepType)
      ? resolveShortScores(sub)
      : {};

    const longItemValues = longColumns.map((c) =>
      isLongStep(sub.stepType) ? (sub.answers[c.id] ?? "") : "",
    );
    const shortItemValues = shortColumns.map((c) =>
      !isLongStep(sub.stepType) ? (sub.answers[c.id] ?? "") : "",
    );

    const cells: unknown[] = [
      "SUBMISSION",
      sub.id,
      participant?.code ?? "",
      participant?.group ?? "",
      batch?.code ?? "",
      batch?.name ?? "",
      sub.stepType,
      sub.sessionNumber ?? "",
      sub.sessionNumber !== null ? getSessionTheme(sub.sessionNumber) : "",
      sub.isVoided,
      sub.voidReason ?? "",
      formatShanghaiTime(sub.voidedAt),
      formatShanghaiIso(sub.voidedAt),
      formatShanghaiTime(sub.openedAt),
      formatShanghaiIso(sub.openedAt),
      formatShanghaiTime(sub.submittedAt),
      formatShanghaiIso(sub.submittedAt),
      "",
      "",
      "",
      "",
      "",
      "",
      timing?.preSubmitToInterventionEnterSec ?? "",
      timing?.interventionDurationSec ?? "",
      timing?.preSubmitToInterventionCompleteSec ?? "",
      timing?.interventionCompleteToPostOpenSec ?? "",
      timing ? timing.isAnomaly : "",
      timing ? timing.anomalyMode : "",
      longScores.sccTotal ?? "",
      longScores.pssTotal ?? "",
      longScores.uwesTotal ?? "",
      longScores.uwesMean ?? "",
      shortScores.panasPA ?? "",
      shortScores.panasNA ?? "",
      shortScores.vasStress ?? "",
      shortScores.vasAnxiety ?? "",
      shortScores.stateSccTotal ?? "",
      ...longItemValues,
      ...shortItemValues,
    ];

    sortableRows.push({
      sortKey: participant?.code ?? sub.participantId,
      timestampMs: new Date(sub.openedAt).getTime(),
      cells,
    });
  }

  for (const item of dataset.interventions) {
    const participant = participantById.get(item.participantId);
    const batch = participant ? batchById.get(participant.batchId) : undefined;
    const timing = !item.isVoided
      ? sessionTimingMap.get(`${item.participantId}:${item.sessionNumber}`)
      : undefined;

    const emptyLong = longColumns.map(() => "");
    const emptyShort = shortColumns.map(() => "");

    const cells: unknown[] = [
      "INTERVENTION",
      item.id,
      participant?.code ?? "",
      participant?.group ?? "",
      batch?.code ?? "",
      batch?.name ?? "",
      "INTERVENTION",
      item.sessionNumber,
      getSessionTheme(item.sessionNumber),
      item.isVoided,
      item.voidReason ?? "",
      formatShanghaiTime(item.voidedAt),
      formatShanghaiIso(item.voidedAt),
      "",
      "",
      "",
      "",
      formatShanghaiTime(item.enteredAt),
      formatShanghaiIso(item.enteredAt),
      formatShanghaiTime(item.externalClickedAt),
      formatShanghaiIso(item.externalClickedAt),
      formatShanghaiTime(item.completedAt),
      formatShanghaiIso(item.completedAt),
      timing?.preSubmitToInterventionEnterSec ?? "",
      timing?.interventionDurationSec ?? "",
      timing?.preSubmitToInterventionCompleteSec ?? "",
      timing?.interventionCompleteToPostOpenSec ?? "",
      timing ? timing.isAnomaly : "",
      timing ? timing.anomalyMode : "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      ...emptyLong,
      ...emptyShort,
    ];

    sortableRows.push({
      sortKey: participant?.code ?? item.participantId,
      timestampMs: new Date(item.enteredAt).getTime(),
      cells,
    });
  }

  sortableRows.sort((a, b) => {
    const codeCmp = a.sortKey.localeCompare(b.sortKey);
    if (codeCmp !== 0) return codeCmp;
    return a.timestampMs - b.timestampMs;
  });

  return buildCsvDocument(
    headers,
    sortableRows.map((r) => r.cells),
  );
}
