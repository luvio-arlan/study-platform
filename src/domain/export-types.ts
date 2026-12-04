import type { StudyGroup } from "./scales";
import type { LongScores, ShortScores } from "./scoring";
import type {
  AnomalyMode,
  ParticipantOverallStatus,
  QuestionnaireStepType,
  SessionTimingResult,
} from "./state-machine";

export interface ExportPlatformConfigSnapshot {
  group1Url: string;
  group2Url: string;
  anomalyThresholdMinutes: number;
  anomalyMode: AnomalyMode;
  group3MinWaitSeconds: number;
}

export interface ExportBatchRecord {
  id: string;
  code: string;
  name: string;
  sessionOrder: number[];
  followUpOpenAt: Date | string | null;
  group3PostTestOpenAt?: Date | string | null;
  isDefault?: boolean;
  dailyUnlockEnabled?: boolean;
}

export interface ExportSubmissionRecord {
  id: string;
  participantId: string;
  stepType: QuestionnaireStepType;
  sessionNumber: number | null;
  openedAt: Date | string;
  submittedAt: Date | string | null;
  answers: Record<string, number | string | null | undefined>;
  /**
   * Optional precomputed scores; when omitted on valid completed records,
   * scores are computed automatically from `answers`.
   */
  scores?: Partial<LongScores & ShortScores> | null;
  isVoided: boolean;
  voidReason: string | null;
  voidedAt: Date | string | null;
}

export interface ExportInterventionRecord {
  id: string;
  participantId: string;
  sessionNumber: number;
  enteredAt: Date | string;
  externalClickedAt: Date | string | null;
  completedAt: Date | string | null;
  isVoided: boolean;
  voidReason: string | null;
  voidedAt: Date | string | null;
}

export interface ExportParticipantRecord {
  id: string;
  code: string;
  group: StudyGroup;
  batchId: string;
  isActive: boolean;
  theraissistAccount?: string | null;
  createdAt?: Date | string;
}

export interface ExportDataset {
  exportedAt: Date | string;
  config: ExportPlatformConfigSnapshot;
  batches: readonly ExportBatchRecord[];
  participants: readonly ExportParticipantRecord[];
  submissions: readonly ExportSubmissionRecord[];
  interventions: readonly ExportInterventionRecord[];
}

export interface ExportFieldNotes {
  rawAnswersVsScores: string;
  interventionDurationNull: string;
  theraissistAccount: string;
  consent: string;
  group3Flow: string;
}

export interface ExportJsonPayload {
  schemaVersion: "1.0";
  exportedAtShanghai: string;
  exportedAtIso: string;
  fieldNotes: ExportFieldNotes;
  configSnapshot: ExportPlatformConfigSnapshot;
  batches: Array<{
    id: string;
    code: string;
    name: string;
    sessionOrder: number[];
    followUpOpenAtShanghai: string;
    followUpOpenAtIso: string;
    group3PostTestOpenAtShanghai: string;
    group3PostTestOpenAtIso: string;
    isDefault: boolean;
  }>;
  participants: Array<{
    id: string;
    code: string;
    group: StudyGroup;
    batchId: string;
    batchCode: string;
    batchName: string;
    isActive: boolean;
    theraissistAccount: string | null;
    overallStatus: ParticipantOverallStatus;
    completedCoreSteps: number;
    totalCoreSteps: number;
    hasAnyTimingAnomaly: boolean;
    sessionTimings: Array<{
      sessionNumber: number;
      theme: string;
      timing: SessionTimingResult;
    }>;
    submissions: Array<{
      id: string;
      stepType: QuestionnaireStepType;
      sessionNumber: number | null;
      sessionTheme: string | null;
      openedAtShanghai: string;
      openedAtIso: string;
      submittedAtShanghai: string;
      submittedAtIso: string;
      isVoided: boolean;
      voidReason: string | null;
      voidedAtShanghai: string;
      voidedAtIso: string;
      answers: Record<string, number | string | null | undefined>;
      scores: Partial<LongScores & ShortScores>;
    }>;
    interventions: Array<{
      id: string;
      sessionNumber: number;
      sessionTheme: string;
      enteredAtShanghai: string;
      enteredAtIso: string;
      externalClickedAtShanghai: string;
      externalClickedAtIso: string;
      completedAtShanghai: string;
      completedAtIso: string;
      isVoided: boolean;
      voidReason: string | null;
      voidedAtShanghai: string;
      voidedAtIso: string;
    }>;
  }>;
}
