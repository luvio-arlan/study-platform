import { describe, expect, it } from "vitest";
import {
  StepAccessError,
  assertCanOpenOrSubmitStep,
  computeParticipantProgress,
  computeSessionTiming,
  formatShanghaiIso,
  formatShanghaiTime,
  getStepLabel,
  type InterventionRecordInput,
  type SubmissionRecordInput,
} from "../state-machine";

describe("Shanghai timezone formatting", () => {
  it("formats UTC timestamps into Asia/Shanghai YYYY-MM-DD HH:mm:ss and +08:00 ISO", () => {
    const utcDate = new Date("2026-05-01T16:30:45.000Z");
    expect(formatShanghaiTime(utcDate)).toBe("2026-05-02 00:30:45");
    expect(formatShanghaiIso(utcDate)).toBe("2026-05-02T00:30:45+08:00");

    expect(formatShanghaiTime("2026-05-01T00:00:00Z")).toBe(
      "2026-05-01 08:00:00",
    );
    expect(formatShanghaiIso("2026-05-01T00:00:00Z")).toBe(
      "2026-05-01T08:00:00+08:00",
    );

    expect(formatShanghaiTime(null)).toBe("");
    expect(formatShanghaiIso(undefined)).toBe("");
  });
});

describe("state machine sequential locking & voiding", () => {
  const pilotOrder = [1, 2, 5, 8];
  const baseNow = new Date("2026-06-01T02:00:00Z");

  it("starts with only BASELINE available and locks all subsequent steps", () => {
    const progress = computeParticipantProgress({
      batchSessionOrder: pilotOrder,
      followUpOpenAt: null,
      now: baseNow,
      submissions: [],
      interventions: [],
    });

    expect(progress.overallStatus).toBe("NOT_STARTED");
    expect(progress.baseline.status).toBe("AVAILABLE");
    expect(progress.nextStep?.key).toBe("BASELINE");
    expect(progress.sessions[0].pre.status).toBe("LOCKED");
    expect(progress.sessions[0].intervention.status).toBe("LOCKED");
    expect(progress.sessions[0].post.status).toBe("LOCKED");
    expect(progress.postTest.status).toBe("LOCKED");
    expect(progress.followUp.status).toBe("LOCKED");

    expect(() =>
      assertCanOpenOrSubmitStep({
        progress,
        stepType: "BASELINE",
        action: "OPEN",
      }),
    ).not.toThrow();

    expect(() =>
      assertCanOpenOrSubmitStep({
        progress,
        stepType: "SESSION_PRE",
        sessionNumber: 1,
        action: "OPEN",
      }),
    ).toThrow(StepAccessError);

    expect(() =>
      assertCanOpenOrSubmitStep({
        progress,
        stepType: "SESSION_PRE",
        sessionNumber: 3, // not in pilotOrder [1,2,5,8]
        action: "OPEN",
      }),
    ).toThrow(StepAccessError);
  });

  it("advances strictly step-by-step: BASELINE -> S1 PRE -> S1 INT -> S1 POST -> S2 PRE ... -> POST_TEST -> FOLLOW_UP", () => {
    const submissions: SubmissionRecordInput[] = [
      {
        id: "sub-base",
        stepType: "BASELINE",
        sessionNumber: null,
        openedAt: "2026-06-01T01:00:00Z",
        submittedAt: "2026-06-01T01:05:00Z",
        isVoided: false,
      },
    ];
    const interventions: InterventionRecordInput[] = [];

    // After BASELINE -> S1 PRE available, BASELINE locked from re-submit
    let progress = computeParticipantProgress({
      batchSessionOrder: [1, 5],
      followUpOpenAt: "2026-06-10T00:00:00Z",
      now: baseNow,
      submissions,
      interventions,
    });
    expect(progress.overallStatus).toBe("IN_PROGRESS");
    expect(progress.baseline.status).toBe("COMPLETED");
    expect(progress.sessions[0].pre.status).toBe("AVAILABLE");
    expect(progress.sessions[0].intervention.status).toBe("LOCKED");
    expect(() =>
      assertCanOpenOrSubmitStep({
        progress,
        stepType: "BASELINE",
        action: "SUBMIT",
      }),
    ).toThrow(StepAccessError);

    // Complete S1 PRE -> unlocks S1 INTERVENTION
    submissions.push({
      id: "sub-s1-pre",
      stepType: "SESSION_PRE",
      sessionNumber: 1,
      openedAt: "2026-06-01T01:10:00Z",
      submittedAt: "2026-06-01T01:15:00Z",
      isVoided: false,
    });
    progress = computeParticipantProgress({
      batchSessionOrder: [1, 5],
      followUpOpenAt: "2026-06-10T00:00:00Z",
      now: baseNow,
      submissions,
      interventions,
    });
    expect(progress.sessions[0].intervention.status).toBe("AVAILABLE");
    expect(progress.sessions[0].post.status).toBe("LOCKED");

    // Complete S1 INTERVENTION -> unlocks S1 POST
    interventions.push({
      id: "int-s1",
      sessionNumber: 1,
      enteredAt: "2026-06-01T01:17:00Z",
      completedAt: "2026-06-01T01:40:00Z",
      isVoided: false,
    });
    progress = computeParticipantProgress({
      batchSessionOrder: [1, 5],
      followUpOpenAt: "2026-06-10T00:00:00Z",
      now: baseNow,
      submissions,
      interventions,
    });
    expect(progress.sessions[0].post.status).toBe("AVAILABLE");
    expect(progress.sessions[1].pre.status).toBe("LOCKED");

    // Complete S1 POST -> unlocks S5 PRE
    submissions.push({
      id: "sub-s1-post",
      stepType: "SESSION_POST",
      sessionNumber: 1,
      openedAt: "2026-06-01T01:42:00Z",
      submittedAt: "2026-06-01T01:48:00Z",
      isVoided: false,
    });
    progress = computeParticipantProgress({
      batchSessionOrder: [1, 5],
      followUpOpenAt: "2026-06-10T00:00:00Z",
      now: baseNow,
      submissions,
      interventions,
    });
    expect(progress.sessions[0].isCompleted).toBe(true);
    expect(progress.sessions[1].pre.status).toBe("AVAILABLE");
    expect(progress.postTest.status).toBe("LOCKED");

    // Complete S5 PRE, INT, POST -> unlocks POST_TEST
    submissions.push({
      id: "sub-s5-pre",
      stepType: "SESSION_PRE",
      sessionNumber: 5,
      openedAt: "2026-06-02T01:00:00Z",
      submittedAt: "2026-06-02T01:05:00Z",
      isVoided: false,
    });
    interventions.push({
      id: "int-s5",
      sessionNumber: 5,
      enteredAt: "2026-06-02T01:06:00Z",
      completedAt: "2026-06-02T01:26:00Z",
      isVoided: false,
    });
    submissions.push({
      id: "sub-s5-post",
      stepType: "SESSION_POST",
      sessionNumber: 5,
      openedAt: "2026-06-02T01:28:00Z",
      submittedAt: "2026-06-02T01:33:00Z",
      isVoided: false,
    });

    progress = computeParticipantProgress({
      batchSessionOrder: [1, 5],
      followUpOpenAt: "2026-06-10T00:00:00Z",
      now: "2026-06-02T02:00:00Z",
      submissions,
      interventions,
    });
    expect(progress.postTest.status).toBe("AVAILABLE");
    expect(progress.followUp.status).toBe("LOCKED");

    // Complete POST_TEST before followUpOpenAt -> FOLLOW_UP remains LOCKED
    submissions.push({
      id: "sub-post",
      stepType: "POST_TEST",
      sessionNumber: null,
      openedAt: "2026-06-02T02:05:00Z",
      submittedAt: "2026-06-02T02:15:00Z",
      isVoided: false,
    });

    progress = computeParticipantProgress({
      batchSessionOrder: [1, 5],
      followUpOpenAt: "2026-06-10T00:00:00Z",
      now: "2026-06-09T23:59:59Z",
      submissions,
      interventions,
    });
    expect(progress.overallStatus).toBe("POST_TEST_COMPLETED");
    expect(progress.followUp.status).toBe("LOCKED");

    // At followUpOpenAt -> FOLLOW_UP unlocks
    progress = computeParticipantProgress({
      batchSessionOrder: [1, 5],
      followUpOpenAt: "2026-06-10T00:00:00Z",
      now: "2026-06-10T00:00:00Z",
      submissions,
      interventions,
    });
    expect(progress.overallStatus).toBe("FOLLOW_UP_OPEN");
    expect(progress.followUp.status).toBe("AVAILABLE");

    // If followUpOpenAt is null -> FOLLOW_UP stays LOCKED even after POST_TEST
    const progressNoFollowUp = computeParticipantProgress({
      batchSessionOrder: [1, 5],
      followUpOpenAt: null,
      now: "2026-06-20T00:00:00Z",
      submissions,
      interventions,
    });
    expect(progressNoFollowUp.followUp.status).toBe("LOCKED");
    expect(progressNoFollowUp.overallStatus).toBe("POST_TEST_COMPLETED");
  });

  it("ignores voided records and automatically re-unlocks the voided step", () => {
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
        id: "sub-s1-pre-voided",
        stepType: "SESSION_PRE",
        sessionNumber: 1,
        openedAt: "2026-06-01T01:10:00Z",
        submittedAt: "2026-06-01T01:15:00Z",
        isVoided: true,
        voidReason: "被试误填",
        voidedAt: "2026-06-01T01:20:00Z",
      },
    ];

    const progress = computeParticipantProgress({
      batchSessionOrder: [1, 2],
      followUpOpenAt: null,
      now: baseNow,
      submissions,
      interventions: [],
    });

    expect(progress.sessions[0].pre.status).toBe("AVAILABLE");
    expect(progress.sessions[0].pre.voidedCount).toBe(1);
    expect(progress.sessions[0].pre.activeRecordId).toBeNull();
    expect(progress.sessions[0].intervention.status).toBe("LOCKED");

    // Re-opening S1 PRE is allowed
    expect(() =>
      assertCanOpenOrSubmitStep({
        progress,
        stepType: "SESSION_PRE",
        sessionNumber: 1,
        action: "OPEN",
      }),
    ).not.toThrow();

    // Also test voiding an intervention re-unlocks intervention
    const withVoidedInt = computeParticipantProgress({
      batchSessionOrder: [1],
      followUpOpenAt: null,
      now: baseNow,
      submissions: [
        ...submissions,
        {
          id: "sub-s1-pre-v2",
          stepType: "SESSION_PRE",
          sessionNumber: 1,
          openedAt: "2026-06-01T01:22:00Z",
          submittedAt: "2026-06-01T01:25:00Z",
          isVoided: false,
        },
      ],
      interventions: [
        {
          id: "int-s1-voided",
          sessionNumber: 1,
          enteredAt: "2026-06-01T01:26:00Z",
          completedAt: "2026-06-01T01:27:00Z",
          isVoided: true,
          voidReason: "误点完成",
          voidedAt: "2026-06-01T01:28:00Z",
        },
      ],
    });
    expect(withVoidedInt.sessions[0].pre.status).toBe("COMPLETED");
    expect(withVoidedInt.sessions[0].intervention.status).toBe("AVAILABLE");
    expect(withVoidedInt.sessions[0].intervention.voidedCount).toBe(1);
    expect(withVoidedInt.sessions[0].post.status).toBe("LOCKED");
  });

  it("enforces Group 3 minimum wait seconds on server-side SUBMIT check", () => {
    const progress = computeParticipantProgress({
      batchSessionOrder: [1],
      followUpOpenAt: null,
      now: "2026-06-01T01:20:00Z",
      submissions: [
        {
          id: "b",
          stepType: "BASELINE",
          sessionNumber: null,
          openedAt: "2026-06-01T01:00:00Z",
          submittedAt: "2026-06-01T01:05:00Z",
          isVoided: false,
        },
        {
          id: "p1",
          stepType: "SESSION_PRE",
          sessionNumber: 1,
          openedAt: "2026-06-01T01:06:00Z",
          submittedAt: "2026-06-01T01:10:00Z",
          isVoided: false,
        },
      ],
      interventions: [],
    });

    // Only 600s elapsed when minWait is 1200s -> rejected
    expect(() =>
      assertCanOpenOrSubmitStep({
        progress,
        stepType: "INTERVENTION",
        sessionNumber: 1,
        action: "SUBMIT",
        group: "G3",
        interventionEnteredAt: "2026-06-01T01:10:00Z",
        now: "2026-06-01T01:20:00Z",
        group3MinWaitSeconds: 1200,
      }),
    ).toThrow(StepAccessError);

    // 1200s elapsed -> allowed
    expect(() =>
      assertCanOpenOrSubmitStep({
        progress,
        stepType: "INTERVENTION",
        sessionNumber: 1,
        action: "SUBMIT",
        group: "G3",
        interventionEnteredAt: "2026-06-01T01:10:00Z",
        now: "2026-06-01T01:30:00Z",
        group3MinWaitSeconds: 1200,
      }),
    ).not.toThrow();
  });
});

describe("computeSessionTiming (TRANSITION_GAPS vs LITERAL_DOC)", () => {
  it("computes all 4 interval durations and distinguishes TRANSITION_GAPS from LITERAL_DOC", () => {
    // pre submitted at 10:00:00
    // intervention entered at 10:02:00 (gap = 120s <= 600s)
    // intervention completed at 10:25:00 (duration = 1380s; pre->complete = 1500s > 600s)
    // post opened at 10:27:00 (gap = 120s <= 600s)
    const pre = {
      submittedAt: "2026-06-01T02:00:00Z",
      isVoided: false,
    };
    const intervention = {
      enteredAt: "2026-06-01T02:02:00Z",
      completedAt: "2026-06-01T02:25:00Z",
      isVoided: false,
    };
    const post = {
      openedAt: "2026-06-01T02:27:00Z",
      isVoided: false,
    };

    const transitionGaps = computeSessionTiming(pre, intervention, post, {
      anomalyThresholdMinutes: 10,
      anomalyMode: "TRANSITION_GAPS",
    });
    expect(transitionGaps).toEqual({
      preSubmitToInterventionEnterSec: 120,
      interventionDurationSec: 1380,
      preSubmitToInterventionCompleteSec: 1500,
      interventionCompleteToPostOpenSec: 120,
      thresholdSeconds: 600,
      anomalyMode: "TRANSITION_GAPS",
      isPreToInterventionAnomaly: false,
      isInterventionToPostAnomaly: false,
      isAnomaly: false,
    });

    const literalDoc = computeSessionTiming(pre, intervention, post, {
      anomalyThresholdMinutes: 10,
      anomalyMode: "LITERAL_DOC",
    });
    expect(literalDoc.isPreToInterventionAnomaly).toBe(true);
    expect(literalDoc.isInterventionToPostAnomaly).toBe(false);
    expect(literalDoc.isAnomaly).toBe(true);
  });

  it("flags transition gaps exceeding threshold in both modes", () => {
    const pre = { submittedAt: "2026-06-01T02:00:00Z", isVoided: false };
    const intervention = {
      enteredAt: "2026-06-01T02:10:01Z", // 601s > 600s
      completedAt: "2026-06-01T02:15:00Z",
      isVoided: false,
    };
    const post = {
      openedAt: "2026-06-01T02:25:01Z", // 601s > 600s
      isVoided: false,
    };

    const res = computeSessionTiming(pre, intervention, post, {
      anomalyThresholdMinutes: 10,
      anomalyMode: "TRANSITION_GAPS",
    });
    expect(res.preSubmitToInterventionEnterSec).toBe(601);
    expect(res.interventionCompleteToPostOpenSec).toBe(601);
    expect(res.isPreToInterventionAnomaly).toBe(true);
    expect(res.isInterventionToPostAnomaly).toBe(true);
    expect(res.isAnomaly).toBe(true);

    // Exactly equal to threshold (600s) is NOT anomalous (strict >)
    const boundary = computeSessionTiming(
      { submittedAt: "2026-06-01T02:00:00Z", isVoided: false },
      {
        enteredAt: "2026-06-01T02:10:00Z",
        completedAt: "2026-06-01T02:20:00Z",
        isVoided: false,
      },
      { openedAt: "2026-06-01T02:30:00Z", isVoided: false },
      { anomalyThresholdMinutes: 10, anomalyMode: "TRANSITION_GAPS" },
    );
    expect(boundary.isAnomaly).toBe(false);
  });
});

describe("getStepLabel group visibility", () => {
  it("shows drawing themes only for G1 and hides them for G2 and G3", () => {
    expect(getStepLabel("SESSION_PRE", 1, "G1")).toBe("第 1 节（画云朵）· 节前测量");
    expect(getStepLabel("INTERVENTION", 1, "G1")).toBe("第 1 节（画云朵）· 干预");
    expect(getStepLabel("SESSION_POST", 1, "G1")).toBe("第 1 节（画云朵）· 节后测量");

    expect(getStepLabel("SESSION_PRE", 1, "G2")).toBe("第 1 节 · 节前测量");
    expect(getStepLabel("INTERVENTION", 1, "G2")).toBe("第 1 节 · 干预");
    expect(getStepLabel("SESSION_POST", 1, "G2")).toBe("第 1 节 · 节后测量");

    expect(getStepLabel("INTERVENTION", 2, "G3")).toBe("第 2 节 · 干预");
  });
});
