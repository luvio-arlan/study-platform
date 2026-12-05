import { getSessionTheme, type SessionNumber, type StudyGroup } from "./scales";

export type StepType =
  | "BASELINE"
  | "SESSION_PRE"
  | "INTERVENTION"
  | "SESSION_POST"
  | "POST_TEST"
  | "FOLLOW_UP";

export type QuestionnaireStepType = Exclude<StepType, "INTERVENTION">;

export type AnomalyMode = "TRANSITION_GAPS" | "LITERAL_DOC";

export type StepStatus = "COMPLETED" | "AVAILABLE" | "LOCKED";

export type ParticipantOverallStatus =
  | "NOT_STARTED"
  | "IN_PROGRESS"
  | "POST_TEST_COMPLETED"
  | "FOLLOW_UP_OPEN"
  | "ALL_COMPLETED";

export interface StepDescriptor {
  type: StepType;
  sessionNumber: number | null;
}

export interface SubmissionRecordInput {
  id: string;
  stepType: QuestionnaireStepType;
  sessionNumber: number | null;
  openedAt: Date | string;
  submittedAt: Date | string | null;
  isVoided: boolean;
  voidReason?: string | null;
  voidedAt?: Date | string | null;
}

export interface InterventionRecordInput {
  id: string;
  sessionNumber: number;
  enteredAt: Date | string;
  externalClickedAt?: Date | string | null;
  completedAt: Date | string | null;
  isVoided: boolean;
  voidReason?: string | null;
  voidedAt?: Date | string | null;
}

export interface TimingConfig {
  anomalyThresholdMinutes: number;
  anomalyMode: AnomalyMode;
  group3MinWaitSeconds?: number;
}

export interface SessionTimingResult {
  preSubmitToInterventionEnterSec: number | null;
  interventionDurationSec: number | null;
  preSubmitToInterventionCompleteSec: number | null;
  interventionCompleteToPostOpenSec: number | null;
  thresholdSeconds: number;
  anomalyMode: AnomalyMode;
  isPreToInterventionAnomaly: boolean;
  isInterventionToPostAnomaly: boolean;
  isAnomaly: boolean;
}

export interface StepState {
  key: string;
  type: StepType;
  sessionNumber: number | null;
  label: string;
  status: StepStatus;
  completedAt: Date | null;
  completedAtShanghai: string | null;
  activeRecordId: string | null;
  voidedCount: number;
  lockReason: string | null;
}

export interface SessionProgressSummary {
  sessionNumber: number;
  theme: string;
  pre: StepState;
  intervention: StepState;
  post: StepState;
  isCompleted: boolean;
  timing: SessionTimingResult;
}

export interface ParticipantProgress {
  batchSessionOrder: number[];
  steps: StepState[];
  baseline: StepState;
  sessions: SessionProgressSummary[];
  postTest: StepState;
  followUp: StepState;
  nextStep: StepState | null;
  completedCoreSteps: number;
  totalCoreSteps: number;
  completedTotalSteps: number;
  totalSteps: number;
  overallStatus: ParticipantOverallStatus;
  hasAnyTimingAnomaly: boolean;
}

export interface ComputeProgressInput {
  batchSessionOrder: readonly number[];
  followUpOpenAt: Date | string | null | undefined;
  group3PostTestOpenAt?: Date | string | null | undefined;
  dailyUnlockEnabled?: boolean;
  now: Date | string;
  submissions: readonly SubmissionRecordInput[];
  interventions: readonly InterventionRecordInput[];
  group?: StudyGroup;
  config?: Partial<TimingConfig>;
}

export type StepAction = "OPEN" | "SUBMIT";

export interface StepAccessCheck {
  allowed: boolean;
  reason: string | null;
  step: StepState | null;
}

export class StepAccessError extends Error {
  readonly statusCode = 403;
  readonly stepType: StepType;
  readonly sessionNumber: number | null;

  constructor(
    message: string,
    stepType: StepType,
    sessionNumber: number | null,
  ) {
    super(message);
    this.name = "StepAccessError";
    this.stepType = stepType;
    this.sessionNumber = sessionNumber;
  }
}

const SHANGHAI_OFFSET_MS = 8 * 60 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

function formatShanghaiDate(date: Date): string {
  const p = getShanghaiParts(date);
  return `${p.year}-${p.month}-${p.day}`;
}

function nextShanghaiDate(date: Date): string {
  const shifted = new Date(date.getTime() + SHANGHAI_OFFSET_MS);
  const nextMidnightUtc =
    Date.UTC(
      shifted.getUTCFullYear(),
      shifted.getUTCMonth(),
      shifted.getUTCDate(),
    ) + ONE_DAY_MS;
  const next = new Date(nextMidnightUtc);
  return `${next.getUTCFullYear()}-${pad2(next.getUTCMonth() + 1)}-${pad2(next.getUTCDate())}`;
}

function toDate(value: Date | string | null | undefined): Date | null {
  if (value === null || value === undefined) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function getShanghaiParts(date: Date): {
  year: number;
  month: string;
  day: string;
  hours: string;
  minutes: string;
  seconds: string;
} {
  // Asia/Shanghai is permanently UTC+08:00 (no DST since 1991).
  const shifted = new Date(date.getTime() + SHANGHAI_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: pad2(shifted.getUTCMonth() + 1),
    day: pad2(shifted.getUTCDate()),
    hours: pad2(shifted.getUTCHours()),
    minutes: pad2(shifted.getUTCMinutes()),
    seconds: pad2(shifted.getUTCSeconds()),
  };
}

/**
 * Formats a Date/ISO string in Asia/Shanghai as `YYYY-MM-DD HH:mm:ss`.
 * Returns `""` when null/undefined/invalid.
 */
export function formatShanghaiTime(
  date: Date | string | null | undefined,
): string {
  const d = toDate(date);
  if (!d) return "";
  const p = getShanghaiParts(d);
  return `${p.year}-${p.month}-${p.day} ${p.hours}:${p.minutes}:${p.seconds}`;
}

/**
 * Formats a Date/ISO string in Asia/Shanghai as ISO8601 `YYYY-MM-DDTHH:mm:ss+08:00`.
 * Returns `""` when null/undefined/invalid.
 */
export function formatShanghaiIso(
  date: Date | string | null | undefined,
): string {
  const d = toDate(date);
  if (!d) return "";
  const p = getShanghaiParts(d);
  return `${p.year}-${p.month}-${p.day}T${p.hours}:${p.minutes}:${p.seconds}+08:00`;
}

export function buildStepKey(
  type: StepType,
  sessionNumber: number | null,
): string {
  if (
    type === "SESSION_PRE" ||
    type === "INTERVENTION" ||
    type === "SESSION_POST"
  ) {
    return `${type}:${sessionNumber}`;
  }
  return type;
}

export function getStepLabel(
  type: StepType,
  sessionNumber: number | null,
  group?: StudyGroup,
): string {
  const showTheme = !group || group === "G1";
  switch (type) {
    case "BASELINE":
      return "基线测量";
    case "POST_TEST":
      return "后测";
    case "FOLLOW_UP":
      return "随访测量";
    case "SESSION_PRE": {
      if (!showTheme) return `第 ${sessionNumber} 节 · 节前测量`;
      const theme =
        sessionNumber !== null ? getSessionTheme(sessionNumber) : "";
      return `第 ${sessionNumber} 节（${theme}）· 节前测量`;
    }
    case "INTERVENTION": {
      if (!showTheme) return `第 ${sessionNumber} 节 · 干预`;
      const theme =
        sessionNumber !== null ? getSessionTheme(sessionNumber) : "";
      return `第 ${sessionNumber} 节（${theme}）· 干预`;
    }
    case "SESSION_POST": {
      if (!showTheme) return `第 ${sessionNumber} 节 · 节后测量`;
      const theme =
        sessionNumber !== null ? getSessionTheme(sessionNumber) : "";
      return `第 ${sessionNumber} 节（${theme}）· 节后测量`;
    }
  }
}

function diffSeconds(
  start: Date | string | null | undefined,
  end: Date | string | null | undefined,
): number | null {
  const startDate = toDate(start);
  const endDate = toDate(end);
  if (!startDate || !endDate) return null;
  return Math.round((endDate.getTime() - startDate.getTime()) / 1000);
}

/**
 * Computes interval durations (seconds) and anomaly flags for a single session.
 * Voided records passed in are treated as absent so callers can pass raw or filtered records safely.
 */
export function computeSessionTiming(
  pre: Pick<SubmissionRecordInput, "submittedAt" | "isVoided"> | null | undefined,
  intervention:
    | Pick<InterventionRecordInput, "enteredAt" | "completedAt" | "isVoided">
    | null
    | undefined,
  post: Pick<SubmissionRecordInput, "openedAt" | "isVoided"> | null | undefined,
  config?: Partial<TimingConfig>,
): SessionTimingResult {
  const anomalyThresholdMinutes = config?.anomalyThresholdMinutes ?? 10;
  const anomalyMode: AnomalyMode = config?.anomalyMode ?? "TRANSITION_GAPS";
  const thresholdSeconds = Math.round(anomalyThresholdMinutes * 60);

  const activePre = pre && !pre.isVoided ? pre : null;
  const activeIntervention =
    intervention && !intervention.isVoided ? intervention : null;
  const activePost = post && !post.isVoided ? post : null;

  const preSubmitToInterventionEnterSec = diffSeconds(
    activePre?.submittedAt,
    activeIntervention?.enteredAt,
  );
  const interventionDurationSec = diffSeconds(
    activeIntervention?.enteredAt,
    activeIntervention?.completedAt,
  );
  const preSubmitToInterventionCompleteSec = diffSeconds(
    activePre?.submittedAt,
    activeIntervention?.completedAt,
  );
  const interventionCompleteToPostOpenSec = diffSeconds(
    activeIntervention?.completedAt,
    activePost?.openedAt,
  );

  const isPreToInterventionAnomaly =
    anomalyMode === "LITERAL_DOC"
      ? preSubmitToInterventionCompleteSec !== null &&
        preSubmitToInterventionCompleteSec > thresholdSeconds
      : preSubmitToInterventionEnterSec !== null &&
        preSubmitToInterventionEnterSec > thresholdSeconds;

  const isInterventionToPostAnomaly =
    interventionCompleteToPostOpenSec !== null &&
    interventionCompleteToPostOpenSec > thresholdSeconds;

  const negativeDuration = [preSubmitToInterventionEnterSec, interventionDurationSec,
    preSubmitToInterventionCompleteSec, interventionCompleteToPostOpenSec].some((sec) => sec !== null && sec < 0);
  const isAnomaly = negativeDuration || isPreToInterventionAnomaly || isInterventionToPostAnomaly;

  return {
    preSubmitToInterventionEnterSec,
    interventionDurationSec,
    preSubmitToInterventionCompleteSec,
    interventionCompleteToPostOpenSec,
    thresholdSeconds,
    anomalyMode,
    isPreToInterventionAnomaly,
    isInterventionToPostAnomaly,
    isAnomaly,
  };
}

function findActiveCompletedSubmission(
  submissions: readonly SubmissionRecordInput[],
  stepType: QuestionnaireStepType,
  sessionNumber: number | null,
): SubmissionRecordInput | null {
  const matches = submissions.filter(
    (s) =>
      !s.isVoided &&
      s.stepType === stepType &&
      (s.sessionNumber ?? null) === sessionNumber &&
      toDate(s.submittedAt) !== null,
  );
  if (matches.length === 0) return null;
  matches.sort((a, b) => {
    const ta = toDate(a.submittedAt)?.getTime() ?? 0;
    const tb = toDate(b.submittedAt)?.getTime() ?? 0;
    return tb - ta;
  });
  return matches[0];
}

function findActiveSubmissionForTiming(
  submissions: readonly SubmissionRecordInput[],
  stepType: QuestionnaireStepType,
  sessionNumber: number | null,
): SubmissionRecordInput | null {
  const completed = findActiveCompletedSubmission(
    submissions,
    stepType,
    sessionNumber,
  );
  if (completed) return completed;
  // For SESSION_POST timing, post.openedAt may exist on an opened-but-not-yet-submitted record
  const drafts = submissions.filter(
    (s) =>
      !s.isVoided &&
      s.stepType === stepType &&
      (s.sessionNumber ?? null) === sessionNumber &&
      toDate(s.openedAt) !== null,
  );
  if (drafts.length === 0) return null;
  drafts.sort((a, b) => {
    const ta = toDate(a.openedAt)?.getTime() ?? 0;
    const tb = toDate(b.openedAt)?.getTime() ?? 0;
    return tb - ta;
  });
  return drafts[0];
}

function findActiveCompletedIntervention(
  interventions: readonly InterventionRecordInput[],
  sessionNumber: number,
): InterventionRecordInput | null {
  const matches = interventions.filter(
    (item) =>
      !item.isVoided &&
      item.sessionNumber === sessionNumber &&
      toDate(item.completedAt) !== null,
  );
  if (matches.length === 0) return null;
  matches.sort((a, b) => {
    const ta = toDate(a.completedAt)?.getTime() ?? 0;
    const tb = toDate(b.completedAt)?.getTime() ?? 0;
    return tb - ta;
  });
  return matches[0];
}

function findActiveInterventionForTiming(
  interventions: readonly InterventionRecordInput[],
  sessionNumber: number,
): InterventionRecordInput | null {
  const completed = findActiveCompletedIntervention(
    interventions,
    sessionNumber,
  );
  if (completed) return completed;
  const entered = interventions.filter(
    (item) =>
      !item.isVoided &&
      item.sessionNumber === sessionNumber &&
      toDate(item.enteredAt) !== null,
  );
  if (entered.length === 0) return null;
  entered.sort((a, b) => {
    const ta = toDate(a.enteredAt)?.getTime() ?? 0;
    const tb = toDate(b.enteredAt)?.getTime() ?? 0;
    return tb - ta;
  });
  return entered[0];
}

function countVoidedSubmissions(
  submissions: readonly SubmissionRecordInput[],
  stepType: QuestionnaireStepType,
  sessionNumber: number | null,
): number {
  return submissions.filter(
    (s) =>
      s.isVoided &&
      s.stepType === stepType &&
      (s.sessionNumber ?? null) === sessionNumber,
  ).length;
}

function countVoidedInterventions(
  interventions: readonly InterventionRecordInput[],
  sessionNumber: number,
): number {
  return interventions.filter(
    (i) => i.isVoided && i.sessionNumber === sessionNumber,
  ).length;
}

/**
 * Pure state machine computing linear progress and strict sequential locks.
 * Voided records (isVoided = true) are completely ignored for unlock progression,
 * so voiding any completed step automatically re-opens that step (and locks subsequent
 * uncompleted steps behind it until re-completed).
 */
export function computeParticipantProgress(
  input: ComputeProgressInput,
): ParticipantProgress {
  const isGroup3 = input.group === "G3";
  const batchSessionOrder = isGroup3 ? [] : [...input.batchSessionOrder];
  const nowDate = toDate(input.now) ?? new Date();
  const followUpOpenDate = toDate(input.followUpOpenAt);
  const group3PostTestOpenDate = toDate(input.group3PostTestOpenAt);

  const orderedDescriptors: StepDescriptor[] = [
    { type: "BASELINE", sessionNumber: null },
  ];
  for (const sessionNumber of batchSessionOrder) {
    orderedDescriptors.push(
      { type: "SESSION_PRE", sessionNumber },
      { type: "INTERVENTION", sessionNumber },
      { type: "SESSION_POST", sessionNumber },
    );
  }
  orderedDescriptors.push(
    { type: "POST_TEST", sessionNumber: null },
    { type: "FOLLOW_UP", sessionNumber: null },
  );

  const steps: StepState[] = [];
  let allPriorCompleted = true;
  let firstIncompleteStepLabel: string | null = null;
  let lastCompletedSessionPostAt: Date | null = null;

  for (const descriptor of orderedDescriptors) {
    const { type, sessionNumber } = descriptor;
    const key = buildStepKey(type, sessionNumber);
    const label = getStepLabel(type, sessionNumber, input.group);

    let activeRecordId: string | null = null;
    let completedAt: Date | null = null;
    let voidedCount = 0;

    if (type === "INTERVENTION") {
      const sn = sessionNumber as SessionNumber;
      const active = findActiveCompletedIntervention(input.interventions, sn);
      activeRecordId = active?.id ?? null;
      completedAt = toDate(active?.completedAt);
      voidedCount = countVoidedInterventions(input.interventions, sn);
    } else {
      const active = findActiveCompletedSubmission(
        input.submissions,
        type,
        sessionNumber,
      );
      activeRecordId = active?.id ?? null;
      completedAt = toDate(active?.submittedAt);
      voidedCount = countVoidedSubmissions(
        input.submissions,
        type,
        sessionNumber,
      );
    }

    const isCompleted = completedAt !== null;
    let status: StepStatus;
    let lockReason: string | null = null;

    if (isCompleted) {
      status = "COMPLETED";
    } else if (!allPriorCompleted) {
      status = "LOCKED";
      lockReason = firstIncompleteStepLabel
        ? `请先完成前序步骤：${firstIncompleteStepLabel}`
        : "请先完成前序步骤";
    } else if (
      type === "SESSION_PRE" &&
      input.dailyUnlockEnabled &&
      lastCompletedSessionPostAt &&
      formatShanghaiDate(nowDate) <= formatShanghaiDate(lastCompletedSessionPostAt)
    ) {
      status = "LOCKED";
      lockReason = `每日限完成一节，下一节将于 ${nextShanghaiDate(lastCompletedSessionPostAt)} 00:00 开放`;
    } else if (type === "POST_TEST" && isGroup3) {
      if (!group3PostTestOpenDate) {
        status = "LOCKED";
        lockReason = "后测（结束问卷）尚未开放，请等待研究团队按批次通知开放";
      } else if (nowDate.getTime() < group3PostTestOpenDate.getTime()) {
        status = "LOCKED";
        lockReason = `后测（结束问卷）将于 ${formatShanghaiTime(group3PostTestOpenDate)} 开放`;
      } else {
        status = "AVAILABLE";
      }
    } else if (type === "FOLLOW_UP") {
      if (!followUpOpenDate) {
        status = "LOCKED";
        lockReason = "随访测量尚未配置开放时间";
      } else if (nowDate.getTime() < followUpOpenDate.getTime()) {
        status = "LOCKED";
        lockReason = `随访测量将于 ${formatShanghaiTime(followUpOpenDate)} 开放`;
      } else {
        status = "AVAILABLE";
      }
    } else {
      status = "AVAILABLE";
    }

    if (type === "SESSION_POST" && isCompleted && completedAt) {
      lastCompletedSessionPostAt = completedAt;
    }

    if (!isCompleted && allPriorCompleted) {
      allPriorCompleted = false;
      firstIncompleteStepLabel = label;
    }

    steps.push({
      key,
      type,
      sessionNumber,
      label,
      status,
      completedAt,
      completedAtShanghai: completedAt ? formatShanghaiTime(completedAt) : null,
      activeRecordId,
      voidedCount,
      lockReason,
    });
  }

  const stepMap = new Map<string, StepState>(steps.map((s) => [s.key, s]));
  const baseline = stepMap.get("BASELINE")!;
  const postTest = stepMap.get("POST_TEST")!;
  const followUp = stepMap.get("FOLLOW_UP")!;

  const sessions: SessionProgressSummary[] = batchSessionOrder.map(
    (sessionNumber) => {
      const pre = stepMap.get(buildStepKey("SESSION_PRE", sessionNumber))!;
      const intervention = stepMap.get(
        buildStepKey("INTERVENTION", sessionNumber),
      )!;
      const post = stepMap.get(buildStepKey("SESSION_POST", sessionNumber))!;

      const timingPre = findActiveSubmissionForTiming(
        input.submissions,
        "SESSION_PRE",
        sessionNumber,
      );
      const timingIntervention = findActiveInterventionForTiming(
        input.interventions,
        sessionNumber,
      );
      const timingPost = findActiveSubmissionForTiming(
        input.submissions,
        "SESSION_POST",
        sessionNumber,
      );

      const timing = computeSessionTiming(
        timingPre,
        timingIntervention,
        timingPost,
        input.config,
      );

      return {
        sessionNumber,
        theme: getSessionTheme(sessionNumber),
        pre,
        intervention,
        post,
        isCompleted:
          pre.status === "COMPLETED" &&
          intervention.status === "COMPLETED" &&
          post.status === "COMPLETED",
        timing,
      };
    },
  );

  const coreSteps = steps.filter((s) => s.type !== "FOLLOW_UP");
  const completedCoreSteps = coreSteps.filter(
    (s) => s.status === "COMPLETED",
  ).length;
  const totalCoreSteps = coreSteps.length;
  const completedTotalSteps = steps.filter(
    (s) => s.status === "COMPLETED",
  ).length;
  const totalSteps = steps.length;
  const nextStep = steps.find((s) => s.status === "AVAILABLE") ?? null;

  let overallStatus: ParticipantOverallStatus;
  if (followUp.status === "COMPLETED" && completedCoreSteps === totalCoreSteps) {
    overallStatus = "ALL_COMPLETED";
  } else if (completedCoreSteps === totalCoreSteps) {
    overallStatus =
      followUp.status === "AVAILABLE" ? "FOLLOW_UP_OPEN" : "POST_TEST_COMPLETED";
  } else if (completedTotalSteps === 0) {
    overallStatus = "NOT_STARTED";
  } else {
    overallStatus = "IN_PROGRESS";
  }

  const hasAnyTimingAnomaly = sessions.some((s) => s.timing.isAnomaly);

  return {
    batchSessionOrder,
    steps,
    baseline,
    sessions,
    postTest,
    followUp,
    nextStep,
    completedCoreSteps,
    totalCoreSteps,
    completedTotalSteps,
    totalSteps,
    overallStatus,
    hasAnyTimingAnomaly,
  };
}

export interface AssertStepAccessInput {
  progress: ParticipantProgress;
  stepType: StepType;
  sessionNumber?: number | null;
  action?: StepAction;
  group?: "G1" | "G2" | "G3";
  interventionEnteredAt?: Date | string | null;
  now?: Date | string;
  group3MinWaitSeconds?: number;
}

export function checkCanOpenOrSubmitStep(
  input: AssertStepAccessInput,
): StepAccessCheck {
  const normalizedSession =
    input.stepType === "SESSION_PRE" ||
    input.stepType === "INTERVENTION" ||
    input.stepType === "SESSION_POST"
      ? (input.sessionNumber ?? null)
      : null;

  if (
    (input.stepType === "SESSION_PRE" ||
      input.stepType === "INTERVENTION" ||
      input.stepType === "SESSION_POST") &&
    (input.group === "G3" ||
      normalizedSession === null ||
      !input.progress.batchSessionOrder.includes(normalizedSession))
  ) {
    return {
      allowed: false,
      reason:
        input.group === "G3"
          ? "组 3 仅需完成基线、后测与随访，不含节次干预环节"
          : "当前批次不包含该节次",
      step: null,
    };
  }

  const key = buildStepKey(input.stepType, normalizedSession);
  const step = input.progress.steps.find((s) => s.key === key) ?? null;

  if (!step) {
    return {
      allowed: false,
      reason: "请求的步骤不存在",
      step: null,
    };
  }

  if (step.status === "COMPLETED") {
    return {
      allowed: false,
      reason: `${step.label}已完成且不可重复提交或修改`,
      step,
    };
  }

  if (step.status === "LOCKED") {
    return {
      allowed: false,
      reason: step.lockReason ?? "该步骤尚未解锁",
      step,
    };
  }

  return {
    allowed: true,
    reason: null,
    step,
  };
}

/**
 * Throws StepAccessError (statusCode 403) when opening or submitting a step is not permitted.
 */
export function assertCanOpenOrSubmitStep(
  input: AssertStepAccessInput,
): StepState {
  const result = checkCanOpenOrSubmitStep(input);
  if (!result.allowed || !result.step) {
    throw new StepAccessError(
      result.reason ?? "当前不允许访问或提交该步骤",
      input.stepType,
      input.sessionNumber ?? null,
    );
  }
  return result.step;
}
