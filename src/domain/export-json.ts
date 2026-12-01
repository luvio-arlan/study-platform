import { getSessionTheme } from "./scales";
import {
  computeParticipantProgress,
  formatShanghaiIso,
  formatShanghaiTime,
  type TimingConfig,
} from "./state-machine";
import { groupByParticipantId, isLongStep, resolveLongScores, resolveShortScores } from "./export-records";
import type { ExportDataset, ExportJsonPayload } from "./export-types";

/**
 * Builds the complete structured JSON export object (and helper stringifier) containing
 * config snapshot, batches, participants, all valid & voided submissions and interventions,
 * raw answers, computed scores, Shanghai + ISO timestamps, and session timing computations.
 */
export function buildExportJsonObject(
  dataset: ExportDataset,
): ExportJsonPayload {
  const batchById = new Map(dataset.batches.map((b) => [b.id, b]));
  const submissionsByParticipant = groupByParticipantId(dataset.submissions);
  const interventionsByParticipant = groupByParticipantId(dataset.interventions);
  const timingConfig: TimingConfig = {
    anomalyThresholdMinutes: dataset.config.anomalyThresholdMinutes,
    anomalyMode: dataset.config.anomalyMode,
    group3MinWaitSeconds: dataset.config.group3MinWaitSeconds,
  };

  return {
    schemaVersion: "1.0",
    exportedAtShanghai: formatShanghaiTime(dataset.exportedAt),
    exportedAtIso: formatShanghaiIso(dataset.exportedAt),
    configSnapshot: { ...dataset.config },
    batches: dataset.batches.map((b) => ({
      id: b.id,
      code: b.code,
      name: b.name,
      sessionOrder: [...b.sessionOrder],
      followUpOpenAtShanghai: formatShanghaiTime(b.followUpOpenAt),
      followUpOpenAtIso: formatShanghaiIso(b.followUpOpenAt),
      isDefault: Boolean(b.isDefault),
    })),
    participants: dataset.participants.map((p) => {
      const batch = batchById.get(p.batchId);
      const batchSessionOrder = batch?.sessionOrder ?? [];
      const pSubs = submissionsByParticipant.get(p.id) ?? [];
      const pInts = interventionsByParticipant.get(p.id) ?? [];

      const progress = computeParticipantProgress({
        batchSessionOrder,
        followUpOpenAt: batch?.followUpOpenAt ?? null,
        now: dataset.exportedAt,
        submissions: pSubs,
        interventions: pInts,
        config: timingConfig,
      });

      return {
        id: p.id,
        code: p.code,
        group: p.group,
        batchId: p.batchId,
        batchCode: batch?.code ?? "",
        batchName: batch?.name ?? "",
        isActive: p.isActive,
        overallStatus: progress.overallStatus,
        completedCoreSteps: progress.completedCoreSteps,
        totalCoreSteps: progress.totalCoreSteps,
        hasAnyTimingAnomaly: progress.hasAnyTimingAnomaly,
        sessionTimings: progress.sessions.map((s) => ({
          sessionNumber: s.sessionNumber,
          theme: s.theme,
          timing: s.timing,
        })),
        submissions: pSubs.map((sub) => ({
          id: sub.id,
          stepType: sub.stepType,
          sessionNumber: sub.sessionNumber,
          sessionTheme:
            sub.sessionNumber !== null
              ? getSessionTheme(sub.sessionNumber)
              : null,
          openedAtShanghai: formatShanghaiTime(sub.openedAt),
          openedAtIso: formatShanghaiIso(sub.openedAt),
          submittedAtShanghai: formatShanghaiTime(sub.submittedAt),
          submittedAtIso: formatShanghaiIso(sub.submittedAt),
          isVoided: sub.isVoided,
          voidReason: sub.voidReason,
          voidedAtShanghai: formatShanghaiTime(sub.voidedAt),
          voidedAtIso: formatShanghaiIso(sub.voidedAt),
          answers: { ...sub.answers },
          scores: isLongStep(sub.stepType)
            ? resolveLongScores(sub)
            : resolveShortScores(sub),
        })),
        interventions: pInts.map((item) => ({
          id: item.id,
          sessionNumber: item.sessionNumber,
          sessionTheme: getSessionTheme(item.sessionNumber),
          enteredAtShanghai: formatShanghaiTime(item.enteredAt),
          enteredAtIso: formatShanghaiIso(item.enteredAt),
          externalClickedAtShanghai: formatShanghaiTime(item.externalClickedAt),
          externalClickedAtIso: formatShanghaiIso(item.externalClickedAt),
          completedAtShanghai: formatShanghaiTime(item.completedAt),
          completedAtIso: formatShanghaiIso(item.completedAt),
          isVoided: item.isVoided,
          voidReason: item.voidReason,
          voidedAtShanghai: formatShanghaiTime(item.voidedAt),
          voidedAtIso: formatShanghaiIso(item.voidedAt),
        })),
      };
    }),
  };
}

export function buildExportJson(dataset: ExportDataset): string {
  return JSON.stringify(buildExportJsonObject(dataset), null, 2);
}
