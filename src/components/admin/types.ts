import type { StatusDotColor } from "@/components/base/badges/status-dot";
import type { StudyGroup } from "@/domain/scales";
import type {
  AnomalyMode,
  ParticipantOverallStatus,
  QuestionnaireStepType,
  SessionTimingResult,
  StepStatus,
  StepType,
} from "@/domain/state-machine";

export type AdminStepStatus = StepStatus;

export interface AdminStepState {
  key: string;
  type: StepType;
  sessionNumber: number | null;
  label: string;
  status: StepStatus;
  completedAt: Date | string | null;
  completedAtShanghai: string | null;
  activeRecordId: string | null;
  voidedCount: number;
  lockReason: string | null;
}

export interface AdminSessionProgressSummary {
  sessionNumber: number;
  theme: string;
  pre: AdminStepState;
  intervention: AdminStepState;
  post: AdminStepState;
  isCompleted: boolean;
  timing: SessionTimingResult;
}

export interface AdminParticipantProgress {
  batchSessionOrder: number[];
  steps: AdminStepState[];
  baseline: AdminStepState;
  sessions: AdminSessionProgressSummary[];
  postTest: AdminStepState;
  followUp: AdminStepState;
  nextStep: AdminStepState | null;
  completedCoreSteps: number;
  totalCoreSteps: number;
  completedTotalSteps: number;
  totalSteps: number;
  overallStatus: ParticipantOverallStatus;
  hasAnyTimingAnomaly: boolean;
}

export interface AdminPlatformConfig {
  group1Url: string;
  group2Url: string;
  anomalyThresholdMinutes: number;
  anomalyMode: AnomalyMode;
  group3MinWaitSeconds: number;
}

export interface AdminBatchRecord {
  id: string;
  code: string;
  name: string;
  sessionOrder: number[];
  followUpOpenAt: string | null;
  followUpOpenAtShanghai?: string | null;
  group3PostTestOpenAt: string | null;
  isDefault: boolean;
  requireOnlineConsent: boolean;
  dailyUnlockEnabled: boolean;
  participantCount?: number;
}

export interface AdminSubmissionRecord {
  id: string;
  stepType: QuestionnaireStepType;
  sessionNumber: number | null;
  openedAt: string;
  openedAtShanghai?: string;
  submittedAt: string | null;
  submittedAtShanghai?: string | null;
  scores?: Record<string, number> | null;
  scoresJson?: string | Record<string, number> | null;
  isVoided: boolean;
  voidReason: string | null;
  voidedAt: string | null;
  voidedAtShanghai?: string | null;
}

export interface AdminInterventionRecord {
  id: string;
  sessionNumber: number;
  enteredAt: string;
  enteredAtShanghai?: string;
  externalClickedAt: string | null;
  externalClickedAtShanghai?: string | null;
  completedAt: string | null;
  completedAtShanghai?: string | null;
  isVoided: boolean;
  voidReason: string | null;
  voidedAt: string | null;
  voidedAtShanghai?: string | null;
}

export interface AdminSessionTimingEntry {
  sessionNumber: number;
  theme?: string;
  timing?: SessionTimingResult;
  preSubmitToInterventionEnterSec?: number | null;
  interventionDurationSec?: number | null;
  preSubmitToInterventionCompleteSec?: number | null;
  interventionCompleteToPostOpenSec?: number | null;
  isPreToInterventionAnomaly?: boolean;
  isInterventionToPostAnomaly?: boolean;
  isAnomaly?: boolean;
}

export interface AdminParticipantRow {
  id: string;
  code: string;
  group: StudyGroup;
  batchId: string;
  batchCode: string;
  batchName: string;
  isActive: boolean;
  theraissistAccount?: string | null;
  notes: string | null;
  recordCount?: number;
  canDelete?: boolean;
  hasActiveSession: boolean;
  activeSessionLastSeenAt: string | null;
  activeSessionLastSeenShanghai: string | null;
  hasAnomaly: boolean;
  anomalyCount: number;
  progress: AdminParticipantProgress;
  submissions: AdminSubmissionRecord[];
  interventions: AdminInterventionRecord[];
  sessionTimings: AdminSessionTimingEntry[];
}

export interface DeleteParticipantResponse {
  ok: boolean;
  deletedId: string;
  deletedCode: string;
}

export interface BatchDeleteBlockedEntry {
  id: string;
  code: string;
  submissionCount: number;
  interventionCount: number;
  consentCount?: number;
  reason: string;
}

export interface BatchDeleteParticipantsResponse {
  deletedCount: number;
  deletedIds: string[];
  deletedCodes: string[];
  blocked: BatchDeleteBlockedEntry[];
  missingIds: string[];
}

export interface BatchStatusParticipantsResponse {
  updatedCount: number;
}

export const OVERALL_STATUS_DOT_COLOR: Record<
  ParticipantOverallStatus,
  StatusDotColor
> = {
  NOT_STARTED: "neutral",
  IN_PROGRESS: "indigo",
  POST_TEST_COMPLETED: "green",
  FOLLOW_UP_OPEN: "yellow",
  ALL_COMPLETED: "green",
};

export function getParticipantRecordCount(row: AdminParticipantRow): number {
  return row.recordCount ?? row.submissions.length + row.interventions.length;
}

export function canDeleteParticipant(row: AdminParticipantRow): boolean {
  return (
    row.canDelete ??
    (row.submissions.length === 0 && row.interventions.length === 0)
  );
}

export interface AdminOverviewStats {
  totalParticipants: number;
  activeSessionsCount: number;
  completedBaselineCount: number;
  completedPostTestCount: number;
  anomalyParticipantCount: number;
  totalAnomalySessions: number;
}

export interface AdminOverviewResponse {
  config: AdminPlatformConfig;
  batches: AdminBatchRecord[];
  stats: AdminOverviewStats;
  participants: AdminParticipantRow[];
}

export function parseAdminScores(
  scores: Record<string, number> | null | undefined,
  scoresJson: string | Record<string, number> | null | undefined,
): Record<string, number> | null {
  const candidate = scores ?? scoresJson;
  if (!candidate) return null;
  if (typeof candidate === "string") {
    try {
      const parsed: unknown = JSON.parse(candidate);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const result: Record<string, number> = {};
        for (const [k, v] of Object.entries(parsed)) {
          if (typeof v === "number") result[k] = v;
        }
        return Object.keys(result).length > 0 ? result : null;
      }
    } catch {
      return null;
    }
    return null;
  }
  return candidate;
}

export function normalizeSessionTiming(
  entry: AdminSessionTimingEntry,
): {
  sessionNumber: number;
  preSubmitToInterventionEnterSec: number | null;
  interventionDurationSec: number | null;
  preSubmitToInterventionCompleteSec: number | null;
  interventionCompleteToPostOpenSec: number | null;
  isPreToInterventionAnomaly: boolean;
  isInterventionToPostAnomaly: boolean;
  isAnomaly: boolean;
} {
  const t = entry.timing;
  return {
    sessionNumber: entry.sessionNumber,
    preSubmitToInterventionEnterSec:
      t?.preSubmitToInterventionEnterSec ??
      entry.preSubmitToInterventionEnterSec ??
      null,
    interventionDurationSec:
      t?.interventionDurationSec ?? entry.interventionDurationSec ?? null,
    preSubmitToInterventionCompleteSec:
      t?.preSubmitToInterventionCompleteSec ??
      entry.preSubmitToInterventionCompleteSec ??
      null,
    interventionCompleteToPostOpenSec:
      t?.interventionCompleteToPostOpenSec ??
      entry.interventionCompleteToPostOpenSec ??
      null,
    isPreToInterventionAnomaly:
      t?.isPreToInterventionAnomaly ??
      entry.isPreToInterventionAnomaly ??
      false,
    isInterventionToPostAnomaly:
      t?.isInterventionToPostAnomaly ??
      entry.isInterventionToPostAnomaly ??
      false,
    isAnomaly: t?.isAnomaly ?? entry.isAnomaly ?? false,
  };
}

export function formatSecondsShort(sec: number | null | undefined): string {
  if (sec === null || sec === undefined) return "—";
  return `${sec} 秒`;
}

/**
 * Convert an ISO date string into an `Asia/Shanghai` datetime-local input value (`YYYY-MM-DDTHH:mm`).
 */
export function isoToShanghaiDatetimeLocal(
  iso: string | null | undefined,
): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const shifted = new Date(d.getTime() + 8 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(
    shifted.getUTCDate(),
  )}T${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}`;
}

/**
 * Convert a datetime-local value interpreted in `Asia/Shanghai` (`+08:00`) into an ISO string.
 */
export function shanghaiDatetimeLocalToIso(localValue: string): string | null {
  const trimmed = localValue.trim();
  if (!trimmed) return null;
  const withSeconds = trimmed.length === 16 ? `${trimmed}:00` : trimmed;
  const parsed = new Date(`${withSeconds}+08:00`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}
