import { beforeEach, expect, it, vi } from "vitest";
import { CONSENT_VERSION } from "../../domain/consent";
import { isConsentRequiredForParticipant, signParticipantConsent } from "../consent-service";
import { buildStudyExport, clickInterventionExternal, completeIntervention, loadParticipantProgressForSsr, submitQuestionnaire, updateParticipant, voidStudyRecord } from "../study-service";

const { db, refresh, peek } = vi.hoisted(() => {
  const client = {
    $queryRaw: vi.fn(),
    participant: { findUnique: vi.fn(), findUniqueOrThrow: vi.fn(), findMany: vi.fn(), update: vi.fn() },
    platformConfig: { findUnique: vi.fn(), findUniqueOrThrow: vi.fn() },
    batch: { findMany: vi.fn() },
    questionnaireSubmission: { updateMany: vi.fn(), findUniqueOrThrow: vi.fn(), update: vi.fn(), create: vi.fn() },
    interventionRecord: { update: vi.fn() },
    consentRecord: { findUnique: vi.fn(), upsert: vi.fn() },
  };
  return { db: { ...client, $transaction: (work: (tx: typeof client) => unknown) => work(client) }, refresh: vi.fn(), peek: vi.fn() };
});
vi.mock("../auth", () => ({ refreshParticipantSession: refresh, peekParticipantSession: peek, getParticipantCookieSession: () => ({ participantId: "p" }) }));
vi.mock("../db", () => ({ db }));
vi.mock("@/domain/consent", () => import("../../domain/consent"));
vi.mock("@/domain/export", () => import("../../domain/export"));
vi.mock("@/domain/scales", () => import("../../domain/scales"));
vi.mock("@/domain/scoring", () => import("../../domain/scoring"));
vi.mock("@/domain/state-machine", () => import("../../domain/state-machine"));

const participant = { id: "p", code: "P", group: "G1", batch: { code: "PILOT", sessionOrder: [1], requireOnlineConsent: false }, questionnaireSubmissions: [], interventionRecords: [] };
beforeEach(() => {
  vi.resetAllMocks();
  refresh.mockResolvedValue(participant);
  db.participant.findUniqueOrThrow.mockResolvedValue(participant);
  db.platformConfig.findUnique.mockResolvedValue({});
  db.platformConfig.findUniqueOrThrow.mockResolvedValue({});
});

it("requires an open matching draft, including when an administrator has opened a replacement", async () => {
  const submit = (submissionId?: string) => submitQuestionnaire({ type: "BASELINE", answers: {}, submissionId });
  await expect(submit()).rejects.toMatchObject({ status: 409 });
  db.participant.findUniqueOrThrow.mockResolvedValue({ ...participant, questionnaireSubmissions: [
    { id: "new", type: "BASELINE", sessionNumber: null, openedAt: new Date(), submittedAt: null, isVoided: false },
  ] });
  await expect(submit("old")).rejects.toMatchObject({ status: 409 });
  await expect(submit("new")).rejects.toMatchObject({ status: 400 }); // Reaches answer validation.
  expect(db.questionnaireSubmission.create).not.toHaveBeenCalled();
  expect(db.questionnaireSubmission.update).not.toHaveBeenCalled();
});

it("rejects stale record IDs for both intervention actions", async () => {
  db.participant.findUniqueOrThrow.mockResolvedValue({ ...participant, interventionRecords: [
    { id: "new", sessionNumber: 1, enteredAt: new Date(), completedAt: null, isVoided: false },
  ] });
  for (const action of [clickInterventionExternal, completeIntervention]) {
    await expect(action(1, "old")).rejects.toMatchObject({ status: 409 });
  }
  expect(db.interventionRecord.update).not.toHaveBeenCalled();
});

it("loads SSR progress without refreshing the participant lock", async () => {
  await expect(loadParticipantProgressForSsr()).resolves.toBeNull();
  peek.mockResolvedValue(participant);
  db.participant.findUnique.mockResolvedValue(participant);
  expect(await loadParticipantProgressForSsr()).toMatchObject({ participant: { code: "P" }, consentRequired: false });
  expect(refresh).not.toHaveBeenCalled();
});

it("requires a new signature after version changes and preserves current signatures", async () => {
  db.consentRecord.findUnique.mockResolvedValue({ consentVersion: "old" });
  const target = { code: "P", batch: { requireOnlineConsent: true } };
  expect(await isConsentRequiredForParticipant(target)).toBe(true);
  const current = { consentVersion: CONSENT_VERSION, participantCode: "P", signedAt: new Date() };
  db.consentRecord.upsert.mockResolvedValue(current);
  await signParticipantConsent();
  expect(db.consentRecord.upsert).toHaveBeenCalledWith(expect.objectContaining({ update: { consentVersion: CONSENT_VERSION, signedAt: expect.any(Date) } }));
  db.consentRecord.findUnique.mockResolvedValue(current);
  expect(await isConsentRequiredForParticipant(target)).toBe(false);
  await signParticipantConsent();
  expect(db.consentRecord.upsert).toHaveBeenCalledTimes(1);
});

it("clears accounts when leaving G1 or editing an existing non-G1 participant", async () => {
  db.participant.update.mockResolvedValue(participant);
  db.$queryRaw.mockResolvedValueOnce([{ group: "G1" }]).mockResolvedValueOnce([{ group: "G2" }]);
  await updateParticipant("p", { group: "G2" });
  await updateParticipant("p", { theraissistAccount: "unexpected" });
  for (const [query] of db.participant.update.mock.calls) expect(query.data.theraissistAccount).toBeNull();
});

it("returns the original void reason on conflict but accepts an identical retry", async () => {
  db.questionnaireSubmission.updateMany.mockResolvedValue({ count: 0 });
  db.questionnaireSubmission.findUniqueOrThrow.mockResolvedValue({ participantId: "p", voidReason: "original" });
  await expect(voidStudyRecord("QUESTIONNAIRE", "id", "original")).resolves.toBeUndefined();
  await expect(voidStudyRecord("QUESTIONNAIRE", "id", "different")).rejects.toMatchObject({ status: 409, message: expect.stringContaining("original") });
});

it("limits concurrent exports, releases failed slots and omits raw answers only for summary", async () => {
  db.batch.findMany.mockResolvedValue([{ code: "PILOT" }, { code: "FORMAL" }]);
  db.participant.findMany.mockRejectedValue(new Error("offline"));
  const first = buildStudyExport("summary-csv");
  const second = buildStudyExport("json");
  await expect(buildStudyExport("details-csv")).rejects.toMatchObject({ status: 429 });
  await expect(first).rejects.toThrow("offline");
  await expect(second).rejects.toThrow("offline");
  expect(db.participant.findMany.mock.calls[0][0].include.questionnaireSubmissions.omit).toEqual({ answersJson: true });
  expect(db.participant.findMany.mock.calls[1][0].include.questionnaireSubmissions.omit).toBeUndefined();
  await expect(buildStudyExport("details-csv")).rejects.toThrow("offline");
});
