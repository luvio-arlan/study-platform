import type { ParticipantProgress, StepState } from "./state-machine";

export type CompletionGuideKind =
  | "next-step"
  | "wait-post-test"
  | "daily-wait"
  | "wait-followup"
  | "all-done";

export interface CompletionGuide {
  kind: CompletionGuideKind;
  badge: string;
  title: string;
  nextLabel: string | null;
  suggestion: string;
  primaryActionLabel: string;
  nextStep: StepState | null;
}

export function buildCompletionGuide(
  completedLabel: string,
  progress: ParticipantProgress,
): CompletionGuide {
  const title = `你已完成「${completedLabel}」`;

  if (progress.nextStep) {
    const nextLabel = progress.nextStep.label;
    const suggestion =
      progress.nextStep.type === "INTERVENTION"
        ? `建议下一步立即进入「${nextLabel}」（请尽量在 10 分钟内进入，以保持研究时序连续）。`
        : `建议下一步进入「${nextLabel}」。`;

    return {
      kind: "next-step",
      badge: "步骤已完成",
      title,
      nextLabel,
      suggestion,
      primaryActionLabel: `立即进入${nextLabel}`,
      nextStep: progress.nextStep,
    };
  }

  const isAllCompleted = progress.overallStatus === "ALL_COMPLETED";
  const isWaitingFollowUp = progress.overallStatus === "POST_TEST_COMPLETED";

  if (!isAllCompleted && !isWaitingFollowUp) {
    if (
      progress.baseline.status === "COMPLETED" &&
      progress.postTest.status === "LOCKED" &&
      progress.sessions.length === 0
    ) {
      return {
        kind: "wait-post-test",
        badge: "基线已完成",
        title,
        nextLabel: "后测",
        suggestion: `你已完成基线测量！${progress.postTest.lockReason || "后测（结束问卷）将在研究团队按批次开放后解锁，请留意通知。"}`,
        primaryActionLabel: "好的，查看进度总览",
        nextStep: null,
      };
    }

    const nextDailyLockedStep = progress.steps.find(
      (step) =>
        step.status === "LOCKED" && Boolean(step.lockReason?.includes("00:00")),
    );

    if (nextDailyLockedStep) {
      return {
        kind: "daily-wait",
        badge: "今日任务已完成",
        title,
        nextLabel: nextDailyLockedStep.label,
        suggestion: `今日章节已全部完成！${nextDailyLockedStep.lockReason}，届时欢迎继续进入「${nextDailyLockedStep.label}」。`,
        primaryActionLabel: "好的，查看进度总览",
        nextStep: null,
      };
    }
  }

  if (isWaitingFollowUp) {
    return {
      kind: "wait-followup",
      badge: "主流程已完成",
      title,
      nextLabel: "随访测量",
      suggestion: `你已完成全部主流程任务！${progress.followUp.lockReason || "随访测量将在开放日期到达后自动解锁，请留意研究团队通知。"}`,
      primaryActionLabel: "好的，查看进度总览",
      nextStep: null,
    };
  }

  return {
    kind: "all-done",
    badge: "全部完成",
    title,
    nextLabel: null,
    suggestion:
      "恭喜！你已完成本研究全部测量与随访任务，衷心感谢你的认真参与与支持。",
    primaryActionLabel: "完成并返回总览",
    nextStep: null,
  };
}
