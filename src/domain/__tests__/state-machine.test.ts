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

  it("simplifies Group 3 to BASELINE -> batch-controlled POST_TEST -> FOLLOW_UP with no sessions", () => {
    const initial = computeParticipantProgress({
      batchSessionOrder: [1, 2, 5, 8],
      followUpOpenAt: "2026-06-20T00:00:00Z",
      group3PostTestOpenAt: null,
      dailyUnlockEnabled: true,
      now: "2026-06-01T01:00:00Z",
      submissions: [],
      interventions: [],
      group: "G3",
    });

    expect(initial.batchSessionOrder).toEqual([]);
    expect(initial.sessions).toEqual([]);
    expect(initial.steps.map((s) => s.type)).toEqual([
      "BASELINE",
      "POST_TEST",
      "FOLLOW_UP",
    ]);
    expect(initial.totalCoreSteps).toBe(2);
    expect(initial.totalSteps).toBe(3);
    expect(initial.hasAnyTimingAnomaly).toBe(false);
    expect(initial.baseline.status).toBe("AVAILABLE");
    expect(initial.postTest.status).toBe("LOCKED");
    expect(initial.followUp.status).toBe("LOCKED");

    // G3 attempting any session step throws StepAccessError
    for (const stepType of ["SESSION_PRE", "INTERVENTION", "SESSION_POST"] as const) {
      expect(() =>
        assertCanOpenOrSubmitStep({
          progress: initial,
          stepType,
          sessionNumber: 1,
          action: "OPEN",
          group: "G3",
        }),
      ).toThrow(StepAccessError);
    }

    const baseSub: SubmissionRecordInput = {
      id: "g3-base",
      stepType: "BASELINE",
      sessionNumber: null,
      openedAt: "2026-06-01T01:00:00Z",
      submittedAt: "2026-06-01T01:05:00Z",
      isVoided: false,
    };

    // After BASELINE with group3PostTestOpenAt = null -> POST_TEST locked
    const waitingUnconfigured = computeParticipantProgress({
      batchSessionOrder: [1, 2, 5, 8],
      followUpOpenAt: "2026-06-20T00:00:00Z",
      group3PostTestOpenAt: null,
      dailyUnlockEnabled: true,
      now: "2026-06-01T01:10:00Z",
      submissions: [baseSub],
      interventions: [],
      group: "G3",
    });
    expect(waitingUnconfigured.baseline.status).toBe("COMPLETED");
    expect(waitingUnconfigured.postTest.status).toBe("LOCKED");
    expect(waitingUnconfigured.postTest.lockReason).toContain("尚未开放");
    expect(waitingUnconfigured.nextStep).toBeNull();
    expect(waitingUnconfigured.overallStatus).toBe("IN_PROGRESS");

    // Before scheduled group3PostTestOpenAt -> POST_TEST locked with formatted Shanghai time
    const waitingScheduled = computeParticipantProgress({
      batchSessionOrder: [1, 2, 5, 8],
      followUpOpenAt: "2026-06-20T00:00:00Z",
      group3PostTestOpenAt: "2026-06-10T00:00:00Z",
      dailyUnlockEnabled: true,
      now: "2026-06-09T23:59:59Z",
      submissions: [baseSub],
      interventions: [],
      group: "G3",
    });
    expect(waitingScheduled.postTest.status).toBe("LOCKED");
    expect(waitingScheduled.postTest.lockReason).toContain("2026-06-10 08:00:00");
    expect(() =>
      assertCanOpenOrSubmitStep({
        progress: waitingScheduled,
        stepType: "POST_TEST",
        action: "OPEN",
        group: "G3",
      }),
    ).toThrow(StepAccessError);

    // At/after group3PostTestOpenAt -> POST_TEST unlocks (unaffected by dailyUnlockEnabled)
    const postTestOpen = computeParticipantProgress({
      batchSessionOrder: [1, 2, 5, 8],
      followUpOpenAt: "2026-06-20T00:00:00Z",
      group3PostTestOpenAt: "2026-06-10T00:00:00Z",
      dailyUnlockEnabled: true,
      now: "2026-06-10T00:00:00Z",
      submissions: [baseSub],
      interventions: [],
      group: "G3",
    });
    expect(postTestOpen.postTest.status).toBe("AVAILABLE");
    expect(postTestOpen.nextStep?.key).toBe("POST_TEST");

    // Complete POST_TEST before followUpOpenAt -> FOLLOW_UP locked
    const postSub: SubmissionRecordInput = {
      id: "g3-post",
      stepType: "POST_TEST",
      sessionNumber: null,
      openedAt: "2026-06-10T01:00:00Z",
      submittedAt: "2026-06-10T01:10:00Z",
      isVoided: false,
    };
    const waitingFollowUp = computeParticipantProgress({
      batchSessionOrder: [1, 2, 5, 8],
      followUpOpenAt: "2026-06-20T00:00:00Z",
      group3PostTestOpenAt: "2026-06-10T00:00:00Z",
      dailyUnlockEnabled: true,
      now: "2026-06-15T00:00:00Z",
      submissions: [baseSub, postSub],
      interventions: [],
      group: "G3",
    });
    expect(waitingFollowUp.overallStatus).toBe("POST_TEST_COMPLETED");
    expect(waitingFollowUp.completedCoreSteps).toBe(2);
    expect(waitingFollowUp.followUp.status).toBe("LOCKED");

    // At followUpOpenAt -> FOLLOW_UP unlocks; completing FOLLOW_UP reaches ALL_COMPLETED
    const followUpOpen = computeParticipantProgress({
      batchSessionOrder: [1, 2, 5, 8],
      followUpOpenAt: "2026-06-20T00:00:00Z",
      group3PostTestOpenAt: "2026-06-10T00:00:00Z",
      dailyUnlockEnabled: true,
      now: "2026-06-20T00:00:00Z",
      submissions: [baseSub, postSub],
      interventions: [],
      group: "G3",
    });
    expect(followUpOpen.overallStatus).toBe("FOLLOW_UP_OPEN");
    expect(followUpOpen.followUp.status).toBe("AVAILABLE");

    const allDone = computeParticipantProgress({
      batchSessionOrder: [1, 2, 5, 8],
      followUpOpenAt: "2026-06-20T00:00:00Z",
      group3PostTestOpenAt: "2026-06-10T00:00:00Z",
      dailyUnlockEnabled: true,
      now: "2026-06-20T01:00:00Z",
      submissions: [
        baseSub,
        postSub,
        {
          id: "g3-follow",
          stepType: "FOLLOW_UP",
          sessionNumber: null,
          openedAt: "2026-06-20T00:10:00Z",
          submittedAt: "2026-06-20T00:20:00Z",
          isVoided: false,
        },
      ],
      interventions: [],
      group: "G3",
    });
    expect(allDone.overallStatus).toBe("ALL_COMPLETED");
    expect(allDone.completedTotalSteps).toBe(3);

    // G1 and G2 still run full sessions and unlock POST_TEST immediately regardless of group3PostTestOpenAt
    for (const group of ["G1", "G2"] as const) {
      const gProgress = computeParticipantProgress({
        batchSessionOrder: [1],
        followUpOpenAt: null,
        group3PostTestOpenAt: null,
        now: "2026-06-01T02:00:00Z",
        group,
        submissions: [
          baseSub,
          {
            id: `${group}-pre1`,
            stepType: "SESSION_PRE",
            sessionNumber: 1,
            openedAt: "2026-06-01T01:10:00Z",
            submittedAt: "2026-06-01T01:12:00Z",
            isVoided: false,
          },
          {
            id: `${group}-post1`,
            stepType: "SESSION_POST",
            sessionNumber: 1,
            openedAt: "2026-06-01T01:30:00Z",
            submittedAt: "2026-06-01T01:35:00Z",
            isVoided: false,
          },
        ],
        interventions: [
          {
            id: `${group}-int1`,
            sessionNumber: 1,
            enteredAt: "2026-06-01T01:13:00Z",
            completedAt: "2026-06-01T01:28:00Z",
            isVoided: false,
          },
        ],
      });
      expect(gProgress.sessions).toHaveLength(1);
      expect(gProgress.totalCoreSteps).toBe(5);
      expect(gProgress.postTest.status).toBe("AVAILABLE");
    }
  });
});

describe("computeSessionTiming (TRANSITION_GAPS vs LITERAL_DOC)", () => {
  it("flags a replacement pre-test submitted after intervention entry in either timing mode", () => {
    for (const anomalyMode of ["TRANSITION_GAPS", "LITERAL_DOC"] as const) {
      const timing = computeSessionTiming({ submittedAt: new Date(1000), isVoided: false },
        { enteredAt: new Date(0), completedAt: new Date(2000), isVoided: false }, null, { anomalyMode });
      expect(timing).toMatchObject({ preSubmitToInterventionEnterSec: -1, isAnomaly: true });
    }
  });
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

describe("computeParticipantProgress daily unlock (Asia/Shanghai calendar day)", () => {
  const baseSubs = [
    {
      id: "b",
      stepType: "BASELINE" as const,
      sessionNumber: null,
      openedAt: "2026-12-03T07:00:00Z", // 2026-12-03 15:00 CST
      submittedAt: "2026-12-03T07:05:00Z",
      isVoided: false,
    },
    {
      id: "pre1",
      stepType: "SESSION_PRE" as const,
      sessionNumber: 1,
      openedAt: "2026-12-03T07:06:00Z",
      submittedAt: "2026-12-03T07:08:00Z",
      isVoided: false,
    },
    {
      id: "post1",
      stepType: "SESSION_POST" as const,
      sessionNumber: 1,
      openedAt: "2026-12-03T07:25:00Z",
      submittedAt: "2026-12-03T07:28:00Z", // 2026-12-03 15:28 CST
      isVoided: false,
    },
  ];
  const baseInts = [
    {
      id: "int1",
      sessionNumber: 1,
      enteredAt: "2026-12-03T07:09:00Z",
      completedAt: "2026-12-03T07:24:00Z",
      isVoided: false,
    },
  ];

  it("allows BASELINE -> first session on the same day, then locks next session until next Shanghai midnight", () => {
    // Baseline done -> Session 1 unlocks immediately same day
    const afterBaseline = computeParticipantProgress({
      batchSessionOrder: [1, 2, 5, 8],
      followUpOpenAt: null,
      dailyUnlockEnabled: true,
      now: "2026-12-03T07:05:30Z",
      submissions: [baseSubs[0]],
      interventions: [],
    });
    expect(afterBaseline.sessions[0].pre.status).toBe("AVAILABLE");

    // Session 1 completed on 2026-12-03 CST -> Session 2 locked at 23:59:59 CST (15:59:59Z)
    const sameDayLate = computeParticipantProgress({
      batchSessionOrder: [1, 2, 5, 8],
      followUpOpenAt: null,
      dailyUnlockEnabled: true,
      now: "2026-12-03T15:59:59Z",
      submissions: baseSubs,
      interventions: baseInts,
    });
    expect(sameDayLate.sessions[1].pre.status).toBe("LOCKED");
    expect(sameDayLate.sessions[1].pre.lockReason).toContain("2026-12-04 00:00");
    expect(sameDayLate.nextStep).toBeNull();
    expect(sameDayLate.overallStatus).toBe("IN_PROGRESS");
    expect(() =>
      assertCanOpenOrSubmitStep({
        progress: sameDayLate,
        stepType: "SESSION_PRE",
        sessionNumber: 2,
        action: "OPEN",
      }),
    ).toThrow(StepAccessError);

    // At 2026-12-04 00:00:00 CST (2026-12-03T16:00:00Z) -> Session 2 unlocks
    const nextDay = computeParticipantProgress({
      batchSessionOrder: [1, 2, 5, 8],
      followUpOpenAt: null,
      dailyUnlockEnabled: true,
      now: "2026-12-03T16:00:00Z",
      submissions: baseSubs,
      interventions: baseInts,
    });
    expect(nextDay.sessions[1].pre.status).toBe("AVAILABLE");
    expect(nextDay.nextStep?.key).toBe("SESSION_PRE:2");
  });

  it("handles year rollover, pilot non-contiguous order [1,2,5,8], same-day POST_TEST, and disabled switch", () => {
    const subsDec31 = [
      ...baseSubs,
      {
        id: "pre2",
        stepType: "SESSION_PRE" as const,
        sessionNumber: 2,
        openedAt: "2026-12-31T14:00:00Z",
        submittedAt: "2026-12-31T14:05:00Z",
        isVoided: false,
      },
      {
        id: "post2",
        stepType: "SESSION_POST" as const,
        sessionNumber: 2,
        openedAt: "2026-12-31T14:30:00Z",
        submittedAt: "2026-12-31T14:35:00Z", // 2026-12-31 22:35 CST
        isVoided: false,
      },
    ];
    const intsDec31 = [
      ...baseInts,
      {
        id: "int2",
        sessionNumber: 2,
        enteredAt: "2026-12-31T14:06:00Z",
        completedAt: "2026-12-31T14:29:00Z",
        isVoided: false,
      },
    ];

    const lockedYearEnd = computeParticipantProgress({
      batchSessionOrder: [1, 2, 5, 8],
      followUpOpenAt: null,
      dailyUnlockEnabled: true,
      now: "2026-12-31T15:50:00Z", // 2026-12-31 23:50 CST
      submissions: subsDec31,
      interventions: intsDec31,
    });
    expect(lockedYearEnd.sessions[2].sessionNumber).toBe(5);
    expect(lockedYearEnd.sessions[2].pre.status).toBe("LOCKED");
    expect(lockedYearEnd.sessions[2].pre.lockReason).toContain("2027-01-01 00:00");

    // Disabled switch unlocks immediately on the same day
    const disabledSwitch = computeParticipantProgress({
      batchSessionOrder: [1, 2, 5, 8],
      followUpOpenAt: null,
      dailyUnlockEnabled: false,
      now: "2026-12-31T15:50:00Z",
      submissions: subsDec31,
      interventions: intsDec31,
    });
    expect(disabledSwitch.sessions[2].pre.status).toBe("AVAILABLE");

    // Final session completed -> POST_TEST unlocks immediately same day
    const afterFinalSession = computeParticipantProgress({
      batchSessionOrder: [1],
      followUpOpenAt: null,
      dailyUnlockEnabled: true,
      now: "2026-12-03T07:30:00Z",
      submissions: baseSubs,
      interventions: baseInts,
    });
    expect(afterFinalSession.postTest.status).toBe("AVAILABLE");
  });
});
