import type { StudyProgressResponse } from "@/components/study/types";
import type { QuestionnaireStepType } from "@/domain/state-machine";

export interface StoredDraft {
  likert: Record<string, number>;
  vas: Record<string, string>;
}

export interface MissingSummaryItem {
  itemId: string;
  label: string;
  reason: string;
}

export function readDraft(key: string): StoredDraft | null {
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredDraft>;
    return {
      likert:
        parsed.likert && typeof parsed.likert === "object" ? parsed.likert : {},
      vas: parsed.vas && typeof parsed.vas === "object" ? parsed.vas : {},
    };
  } catch {
    return null;
  }
}

/**
 * A 403 on submit may simply mean the step already advanced to COMPLETED in
 * another tab/session. Re-read progress to distinguish that from a real block.
 */
export async function isStepCompletedRemote(
  stepType: QuestionnaireStepType,
  sessionNumber: number | null,
): Promise<boolean> {
  try {
    const res = await fetch("/api/study/progress", {
      method: "GET",
      cache: "no-store",
    });
    if (!res.ok) return false;
    const payload = (await res.json().catch(() => null)) as
      | StudyProgressResponse
      | null;
    const step = payload?.progress.steps.find(
      (item) =>
        item.type === stepType && item.sessionNumber === sessionNumber,
    );
    return step?.status === "COMPLETED";
  } catch {
    return false;
  }
}
