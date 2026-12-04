import { describe, expect, it } from "vitest";
import { buildCompletionGuide } from "../completion-guide";
import {
  computeParticipantProgress,
  type InterventionRecordInput,
  type SubmissionRecordInput,
} from "../state-machine";

describe("buildCompletionGuide", () => {
  it("guides immediately to the next regular step after baseline or consent", () => {
    const progress = computeParticipantProgress({
      batchSessionOrder: [1, 2],
      followUpOpenAt: null,
      now: "2026-06-01T02:00:00Z",
      submissions: [],
      interventions: [],
      group: "G1",
    });

    const guide = buildCompletionGuide("知情同意书签署", progress);

    expect(guide).toEqual({
      kind: "next-step",
      badge: "步骤已完成",
      title: "你已完成「知情同意书签署」",
      nextLabel: "基线测量",
      suggestion: "建议下一步进入「基线测量」。",
      primaryActionLabel: "立即进入基线测量",
      nextStep: progress.baseline,
    });
  });

  it("includes the 10-minute timing reminder when the next step is INTERVENTION", () => {
    const submissions: SubmissionRecordInput[] = [
      {
        id: "sub-base",
        stepType: "BASELINE",
        sessionNumber: null,
        openedAt: "2026-06-01T01:00:00Z",
        submittedAt: "2026-06-01T01:05:00Z",
        isVoided: false,
      },
      {
        id: "sub-s1-pre",
        stepType: "SESSION_PRE",
        sessionNumber: 1,
        openedAt: "2026-06-01T01:10:00Z",
        submittedAt: "2026-06-01T01:15:00Z",
        isVoided: false,
      },
    ];

    const progress = computeParticipantProgress({
      batchSessionOrder: [1, 2],
      followUpOpenAt: null,
      now: "2026-06-01T01:16:00Z",
      submissions,
      interventions: [],
      group: "G1",
    });

    const guide = buildCompletionGuide("第 1 节（画云朵）· 节前测量", progress);

    expect(guide.kind).toBe("next-step");
    expect(guide.badge).toBe("步骤已完成");
    expect(guide.title).toBe("你已完成「第 1 节（画云朵）· 节前测量」");
    expect(guide.nextLabel).toBe("第 1 节（画云朵）· 干预");
    expect(guide.suggestion).toBe(
      "建议下一步立即进入「第 1 节（画云朵）· 干预」（请尽量在 10 分钟内进入，以保持研究时序连续）。",
    );
    expect(guide.primaryActionLabel).toBe("立即进入第 1 节（画云朵）· 干预");
    expect(guide.nextStep?.key).toBe("INTERVENTION:1");
  });

  it("guides participants waiting for next-day 00:00 unlock when daily lock is active", () => {
    const submissions: SubmissionRecordInput[] = [
      {
        id: "sub-base",
        stepType: "BASELINE",
        sessionNumber: null,
        openedAt: "2026-12-03T07:00:00Z",
        submittedAt: "2026-12-03T07:05:00Z",
        isVoided: false,
      },
      {
        id: "sub-s1-pre",
        stepType: "SESSION_PRE",
        sessionNumber: 1,
        openedAt: "2026-12-03T07:06:00Z",
        submittedAt: "2026-12-03T07:08:00Z",
        isVoided: false,
      },
      {
        id: "sub-s1-post",
        stepType: "SESSION_POST",
        sessionNumber: 1,
        openedAt: "2026-12-03T07:25:00Z",
        submittedAt: "2026-12-03T07:28:00Z",
        isVoided: false,
      },
    ];
    const interventions: InterventionRecordInput[] = [
      {
        id: "int-s1",
        sessionNumber: 1,
        enteredAt: "2026-12-03T07:09:00Z",
        completedAt: "2026-12-03T07:24:00Z",
        isVoided: false,
      },
    ];

    const progress = computeParticipantProgress({
      batchSessionOrder: [1, 2],
      followUpOpenAt: null,
      dailyUnlockEnabled: true,
      now: "2026-12-03T08:00:00Z",
      submissions,
      interventions,
      group: "G2",
    });

    const guide = buildCompletionGuide("第 1 节 · 节后测量", progress);

    expect(guide).toEqual({
      kind: "daily-wait",
      badge: "今日任务已完成",
      title: "你已完成「第 1 节 · 节后测量」",
      nextLabel: "第 2 节 · 节前测量",
      suggestion:
        "今日章节已全部完成！每日限完成一节，下一节将于 2026-12-04 00:00 开放，届时欢迎继续进入「第 2 节 · 节前测量」。",
      primaryActionLabel: "好的，查看进度总览",
      nextStep: null,
    });
  });

  it("guides participants waiting for follow-up after post-test completion", () => {
    const submissions: SubmissionRecordInput[] = [
      {
        id: "sub-base",
        stepType: "BASELINE",
        sessionNumber: null,
        openedAt: "2026-06-01T01:00:00Z",
        submittedAt: "2026-06-01T01:05:00Z",
        isVoided: false,
      },
      {
        id: "sub-s1-pre",
        stepType: "SESSION_PRE",
        sessionNumber: 1,
        openedAt: "2026-06-01T01:06:00Z",
        submittedAt: "2026-06-01T01:08:00Z",
        isVoided: false,
      },
      {
        id: "sub-s1-post",
        stepType: "SESSION_POST",
        sessionNumber: 1,
        openedAt: "2026-06-01T01:25:00Z",
        submittedAt: "2026-06-01T01:28:00Z",
        isVoided: false,
      },
      {
        id: "sub-post",
        stepType: "POST_TEST",
        sessionNumber: null,
        openedAt: "2026-06-01T01:30:00Z",
        submittedAt: "2026-06-01T01:40:00Z",
        isVoided: false,
      },
    ];
    const interventions: InterventionRecordInput[] = [
      {
        id: "int-s1",
        sessionNumber: 1,
        enteredAt: "2026-06-01T01:09:00Z",
        completedAt: "2026-06-01T01:24:00Z",
        isVoided: false,
      },
    ];

    const progress = computeParticipantProgress({
      batchSessionOrder: [1],
      followUpOpenAt: "2026-06-15T00:00:00Z",
      now: "2026-06-01T01:45:00Z",
      submissions,
      interventions,
      group: "G3",
    });

    const guide = buildCompletionGuide("后测", progress);

    expect(guide).toEqual({
      kind: "wait-followup",
      badge: "主流程已完成",
      title: "你已完成「后测」",
      nextLabel: "随访测量",
      suggestion:
        "你已完成全部主流程任务！随访测量将于 2026-06-15 08:00:00 开放",
      primaryActionLabel: "好的，查看进度总览",
      nextStep: null,
    });
  });

  it("celebrates full completion after follow-up submission", () => {
    const submissions: SubmissionRecordInput[] = [
      {
        id: "sub-base",
        stepType: "BASELINE",
        sessionNumber: null,
        openedAt: "2026-06-01T01:00:00Z",
        submittedAt: "2026-06-01T01:05:00Z",
        isVoided: false,
      },
      {
        id: "sub-s1-pre",
        stepType: "SESSION_PRE",
        sessionNumber: 1,
        openedAt: "2026-06-01T01:06:00Z",
        submittedAt: "2026-06-01T01:08:00Z",
        isVoided: false,
      },
      {
        id: "sub-s1-post",
        stepType: "SESSION_POST",
        sessionNumber: 1,
        openedAt: "2026-06-01T01:25:00Z",
        submittedAt: "2026-06-01T01:28:00Z",
        isVoided: false,
      },
      {
        id: "sub-post",
        stepType: "POST_TEST",
        sessionNumber: null,
        openedAt: "2026-06-01T01:30:00Z",
        submittedAt: "2026-06-01T01:40:00Z",
        isVoided: false,
      },
      {
        id: "sub-follow",
        stepType: "FOLLOW_UP",
        sessionNumber: null,
        openedAt: "2026-06-15T01:00:00Z",
        submittedAt: "2026-06-15T01:10:00Z",
        isVoided: false,
      },
    ];
    const interventions: InterventionRecordInput[] = [
      {
        id: "int-s1",
        sessionNumber: 1,
        enteredAt: "2026-06-01T01:09:00Z",
        completedAt: "2026-06-01T01:24:00Z",
        isVoided: false,
      },
    ];

    const progress = computeParticipantProgress({
      batchSessionOrder: [1],
      followUpOpenAt: "2026-06-15T00:00:00Z",
      now: "2026-06-15T01:12:00Z",
      submissions,
      interventions,
      group: "G1",
    });

    const guide = buildCompletionGuide("随访测量", progress);

    expect(guide).toEqual({
      kind: "all-done",
      badge: "全部完成",
      title: "你已完成「随访测量」",
      nextLabel: null,
      suggestion:
        "恭喜！你已完成本研究全部测量与随访任务，衷心感谢你的认真参与与支持。",
      primaryActionLabel: "完成并返回总览",
      nextStep: null,
    });
  });

  it("guides G3 participants waiting for batch post-test open after baseline", () => {
    const baselineOnly: SubmissionRecordInput[] = [
      {
        id: "g3-base",
        stepType: "BASELINE",
        sessionNumber: null,
        openedAt: "2026-06-01T01:00:00Z",
        submittedAt: "2026-06-01T01:05:00Z",
        isVoided: false,
      },
    ];

    const lockedProgress = computeParticipantProgress({
      batchSessionOrder: [1, 2, 5, 8],
      followUpOpenAt: null,
      group3PostTestOpenAt: "2026-06-15T00:00:00Z",
      now: "2026-06-01T01:10:00Z",
      submissions: baselineOnly,
      interventions: [],
      group: "G3",
    });

    const lockedGuide = buildCompletionGuide("基线测量", lockedProgress);
    expect(lockedGuide).toEqual({
      kind: "wait-post-test",
      badge: "基线已完成",
      title: "你已完成「基线测量」",
      nextLabel: "后测",
      suggestion:
        "你已完成基线测量！后测（结束问卷）将于 2026-06-15 08:00:00 开放",
      primaryActionLabel: "好的，查看进度总览",
      nextStep: null,
    });

    const openProgress = computeParticipantProgress({
      batchSessionOrder: [1, 2, 5, 8],
      followUpOpenAt: null,
      group3PostTestOpenAt: "2026-06-01T00:00:00Z",
      now: "2026-06-01T01:10:00Z",
      submissions: baselineOnly,
      interventions: [],
      group: "G3",
    });

    const openGuide = buildCompletionGuide("基线测量", openProgress);
    expect(openGuide.kind).toBe("next-step");
    expect(openGuide.nextStep?.type).toBe("POST_TEST");
  });
});
