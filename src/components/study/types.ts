import type { ChipColor } from "@/components/base/badges/chip";
import type { StudyGroup } from "@/domain/scales";
import type {
  AnomalyMode,
  ParticipantOverallStatus,
  ParticipantProgress,
  QuestionnaireStepType,
  StepType,
} from "@/domain/state-machine";

export interface ParticipantIdentity {
  id: string;
  code: string;
  group: StudyGroup;
  batchCode: string;
  batchName: string;
}

export interface PublicPlatformConfig {
  group1Url: string;
  group2Url: string;
  group3MinWaitSeconds: number;
  anomalyThresholdMinutes: number;
  anomalyMode: AnomalyMode;
}

export interface StudyProgressResponse {
  participant: ParticipantIdentity;
  config: PublicPlatformConfig;
  progress: ParticipantProgress;
  consentRequired?: boolean;
}

export interface QuestionnaireOpenResponse {
  submissionId: string;
  type: QuestionnaireStepType;
  sessionNumber: number | null;
  openedAt: string;
  openedAtShanghai: string;
  participant?: ParticipantIdentity;
}

export interface QuestionnaireSubmitResponse {
  submissionId: string;
  submittedAt: string;
  submittedAtShanghai: string;
  scores: Record<string, number>;
}

export interface InterventionEnterResponse {
  recordId: string;
  sessionNumber: number;
  group: StudyGroup;
  enteredAt: string;
  enteredAtShanghai: string;
  externalClickedAt: string | null;
  externalUrl: string | null;
  theraissistAccount: string | null;
  group3MinWaitSeconds: number;
  participant?: ParticipantIdentity;
}

export const GROUP_CHIP_COLORS: Record<StudyGroup, ChipColor> = {
  G1: "gray",
  G2: "neutral",
  G3: "soft",
};

export const GROUP_SHORT_NAMES: Record<StudyGroup, string> = {
  G1: "组 1 · TherAIssist",
  G2: "组 2 · 倾心平台",
  G3: "组 3 · 前后测对照",
};

export const OVERALL_STATUS_META: Record<
  ParticipantOverallStatus,
  { label: string; color: ChipColor }
> = {
  NOT_STARTED: { label: "待开始", color: "neutral" },
  IN_PROGRESS: { label: "进行中", color: "blue" },
  POST_TEST_COMPLETED: { label: "已完成主流程", color: "lime" },
  FOLLOW_UP_OPEN: { label: "随访已开放", color: "neutral" },
  ALL_COMPLETED: { label: "全部完成", color: "lime" },
};

export function stepToHref(
  type: StepType,
  sessionNumber: number | null,
): string {
  switch (type) {
    case "BASELINE":
      return "/questionnaire/baseline";
    case "POST_TEST":
      return "/questionnaire/post-test";
    case "FOLLOW_UP":
      return "/questionnaire/follow-up";
    case "SESSION_PRE":
      return `/questionnaire/session-pre?session=${sessionNumber ?? ""}`;
    case "SESSION_POST":
      return `/questionnaire/session-post?session=${sessionNumber ?? ""}`;
    case "INTERVENTION":
      return `/intervention/${sessionNumber ?? ""}`;
  }
}

export function routeSlugToQuestionnaireType(
  slug: string,
): QuestionnaireStepType | null {
  switch (slug) {
    case "baseline":
      return "BASELINE";
    case "session-pre":
      return "SESSION_PRE";
    case "session-post":
      return "SESSION_POST";
    case "post-test":
      return "POST_TEST";
    case "follow-up":
      return "FOLLOW_UP";
    default:
      return null;
  }
}

export function isLongQuestionnaireType(type: QuestionnaireStepType): boolean {
  return (
    type === "BASELINE" || type === "POST_TEST" || type === "FOLLOW_UP"
  );
}

export function formatMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}
