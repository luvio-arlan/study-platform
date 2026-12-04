import { getSessionTheme } from "./scales";
import {
  computeParticipantProgress,
  formatShanghaiIso,
  formatShanghaiTime,
  type TimingConfig,
} from "./state-machine";
import { groupByParticipantId, isLongStep, resolveLongScores, resolveShortScores } from "./export-records";
import type { ExportDataset, ExportFieldNotes, ExportJsonPayload } from "./export-types";

const EXPORT_FIELD_NOTES: ExportFieldNotes = {
  rawAnswersVsScores:
    "submissions[*].answers 存储前端量表选项位置原始值：其中 PSS-10（pss_1–pss_10）存 1–5、UWES-9（uwes_1–uwes_9）存 1–7、SCC-12 存 1–5、PANAS-20 存 1–5、VAS 存 0–100 整数、State SCC-4 存 1–5；而 submissions[*].scores 已严格按标准量表口径完成换算与反向计分（PSS-10 先由 1–5 减 1 换算为 0–4 并对第 4、5、7、8 题反向计分，总分 0–40；UWES-9 先由 1–7 减 1 换算为 0–6，总分 0–54、均分 0–6；SCC-12 除第 6、11 题外其余反向计分，总分 12–60；State SCC-4 全部反向计分，总分 4–20）。分析时请直接使用 scores，避免直接累加 answers 中的 PSS/UWES 原始选项位置。",
  interventionDurationNull:
    "sessionTimings[*].timing.interventionDurationSec 按 intervention.completedAt - intervention.enteredAt（秒）计算；当被试已进入某节干预页（含已点击外部链接）但尚未点击「我已完成本次干预」时，completedAt 为空，因此 interventionDurationSec（以及 preSubmitToInterventionCompleteSec、interventionCompleteToPostOpenSec）为 null，属于未完成的正常业务逻辑，并非回填遗漏。",
  theraissistAccount:
    "participants[*].theraissistAccount 为管理端给组 1（G1）被试配置的 TherAIssist 绘画系统登录账号，用于与 TherAIssist 后台记录对齐；非组 1 或未配置时为 null。",
  consent:
    "根据伦理委员会「签字同意部分不存入研究数据」要求，知情同意书电子签署记录与问卷/干预研究数据分表独立存储，不在本文件中合并；请通过管理端「知情同意签署记录（独立导出）」获取（含被试编号、签署时间、同意书版本号）。",
  group3Flow:
    "组 3（G3，前后测对照组）仅需完成基线测量、按批次开放的后测（结束问卷）及随访测量共 3 份长问卷，不含节次干预及节前/节后短问卷；因此其 totalCoreSteps = 2、sessionTimings = []、汇总 CSV 中各节次列均留空且不计为时序异常，无节次记录属正常研究设计，并非数据缺失。",
};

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
    fieldNotes: { ...EXPORT_FIELD_NOTES },
    configSnapshot: { ...dataset.config },
    batches: dataset.batches.map((b) => ({
      id: b.id,
      code: b.code,
      name: b.name,
      sessionOrder: [...b.sessionOrder],
      followUpOpenAtShanghai: formatShanghaiTime(b.followUpOpenAt),
      followUpOpenAtIso: formatShanghaiIso(b.followUpOpenAt),
      group3PostTestOpenAtShanghai: formatShanghaiTime(b.group3PostTestOpenAt),
      group3PostTestOpenAtIso: formatShanghaiIso(b.group3PostTestOpenAt),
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
        group3PostTestOpenAt: batch?.group3PostTestOpenAt ?? null,
        dailyUnlockEnabled: batch?.dailyUnlockEnabled ?? false,
        now: dataset.exportedAt,
        submissions: pSubs,
        interventions: pInts,
        group: p.group,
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
        theraissistAccount: p.theraissistAccount ?? null,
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
