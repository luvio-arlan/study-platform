import {
  scoreLongQuestionnaire,
  scoreShortQuestionnaire,
  type LongScores,
  type ShortScores,
} from "./scoring";
import type { QuestionnaireStepType } from "./state-machine";
import type { ExportInterventionRecord, ExportSubmissionRecord } from "./export-types";

export function groupByParticipantId<T extends { participantId: string }>(records: readonly T[]): Map<string, T[]> {
  const grouped = new Map<string, T[]>();
  for (const record of records) {
    let list = grouped.get(record.participantId);
    if (!list) {
      list = [];
      grouped.set(record.participantId, list);
    }
    list.push(record);
  }
  return grouped;
}

export function countVoided(records: readonly { isVoided: boolean }[]): number {
  let count = 0;
  for (const record of records) {
    if (record.isVoided) count++;
  }
  return count;
}

export function isLongStep(stepType: QuestionnaireStepType): boolean {
  return (
    stepType === "BASELINE" ||
    stepType === "POST_TEST" ||
    stepType === "FOLLOW_UP"
  );
}

export function resolveLongScores(
  sub: ExportSubmissionRecord | null | undefined,
): Partial<LongScores> {
  if (!sub) return {};
  if (
    sub.scores &&
    typeof sub.scores.sccTotal === "number" &&
    typeof sub.scores.pssTotal === "number" &&
    typeof sub.scores.uwesTotal === "number" &&
    typeof sub.scores.uwesMean === "number"
  ) {
    return {
      sccTotal: sub.scores.sccTotal,
      pssTotal: sub.scores.pssTotal,
      uwesTotal: sub.scores.uwesTotal,
      uwesMean: sub.scores.uwesMean,
    };
  }
  try {
    return scoreLongQuestionnaire(sub.answers);
  } catch {
    return sub.scores ?? {};
  }
}

export function resolveShortScores(
  sub: ExportSubmissionRecord | null | undefined,
): Partial<ShortScores> {
  if (!sub) return {};
  if (
    sub.scores &&
    typeof sub.scores.panasPA === "number" &&
    typeof sub.scores.panasNA === "number" &&
    typeof sub.scores.vasStress === "number" &&
    typeof sub.scores.vasAnxiety === "number" &&
    typeof sub.scores.stateSccTotal === "number"
  ) {
    return {
      panasPA: sub.scores.panasPA,
      panasNA: sub.scores.panasNA,
      vasStress: sub.scores.vasStress,
      vasAnxiety: sub.scores.vasAnxiety,
      stateSccTotal: sub.scores.stateSccTotal,
    };
  }
  try {
    return scoreShortQuestionnaire(sub.answers);
  } catch {
    return sub.scores ?? {};
  }
}

export function latestActiveSubmission(
  submissions: readonly ExportSubmissionRecord[],
  stepType: QuestionnaireStepType,
  sessionNumber: number | null,
): ExportSubmissionRecord | null {
  const active = submissions.filter(
    (s) =>
      !s.isVoided &&
      s.stepType === stepType &&
      (s.sessionNumber ?? null) === sessionNumber &&
      s.submittedAt !== null,
  );
  if (active.length === 0) return null;
  active.sort(
    (a, b) =>
      new Date(b.submittedAt ?? 0).getTime() -
      new Date(a.submittedAt ?? 0).getTime(),
  );
  return active[0];
}

export function latestActiveSubmissionOrDraft(
  submissions: readonly ExportSubmissionRecord[],
  stepType: QuestionnaireStepType,
  sessionNumber: number | null,
): ExportSubmissionRecord | null {
  const completed = latestActiveSubmission(submissions, stepType, sessionNumber);
  if (completed) return completed;
  const drafts = submissions.filter(
    (s) =>
      !s.isVoided &&
      s.stepType === stepType &&
      (s.sessionNumber ?? null) === sessionNumber,
  );
  if (drafts.length === 0) return null;
  drafts.sort(
    (a, b) => new Date(b.openedAt).getTime() - new Date(a.openedAt).getTime(),
  );
  return drafts[0];
}

export function latestActiveIntervention(
  interventions: readonly ExportInterventionRecord[],
  sessionNumber: number,
): ExportInterventionRecord | null {
  const completed = interventions.filter(
    (i) =>
      !i.isVoided &&
      i.sessionNumber === sessionNumber &&
      i.completedAt !== null,
  );
  if (completed.length > 0) {
    completed.sort(
      (a, b) =>
        new Date(b.completedAt ?? 0).getTime() -
        new Date(a.completedAt ?? 0).getTime(),
    );
    return completed[0];
  }
  const entered = interventions.filter(
    (i) => !i.isVoided && i.sessionNumber === sessionNumber,
  );
  if (entered.length === 0) return null;
  entered.sort(
    (a, b) => new Date(b.enteredAt).getTime() - new Date(a.enteredAt).getTime(),
  );
  return entered[0];
}
