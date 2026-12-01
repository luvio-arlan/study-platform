import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "../http";
import { deleteParticipant, deleteParticipantsBatch, updateParticipantsStatusBatch } from "../study-service";

const { db, tx } = vi.hoisted(() => {
  const tx = {
    $queryRaw: vi.fn(),
    participant: { delete: vi.fn(), deleteMany: vi.fn() },
    questionnaireSubmission: { count: vi.fn(), groupBy: vi.fn() },
    interventionRecord: { count: vi.fn(), groupBy: vi.fn() },
  };
  const db = {
    $transaction: vi.fn((work: (client: typeof tx) => Promise<unknown>) => work(tx)),
    participant: { updateMany: vi.fn() },
  };
  return { db, tx };
});

vi.mock("../db", () => ({ db }));

// Vitest does not resolve Next's tsconfig aliases; use the real domain modules.
vi.mock("@/domain/export", () => import("../../domain/export"));
vi.mock("@/domain/scales", () => import("../../domain/scales"));
vi.mock("@/domain/scoring", () => import("../../domain/scoring"));
vi.mock("@/domain/state-machine", () => import("../../domain/state-machine"));

beforeEach(() => {
  vi.resetAllMocks();
});

describe("deleteParticipant", () => {
  const unused = { id: "unused", code: "G1-UNUSED" };

  it("deletes an unused participant after locking and checking both record tables", async () => {
    tx.$queryRaw.mockResolvedValue([unused]);
    tx.questionnaireSubmission.count.mockResolvedValue(0);
    tx.interventionRecord.count.mockResolvedValue(0);

    await expect(deleteParticipant(unused.id)).resolves.toEqual({ ok: true, deletedId: unused.id, deletedCode: unused.code });
    expect(tx.$queryRaw).toHaveBeenCalledWith(
      expect.arrayContaining([expect.stringContaining('FROM "Participant" WHERE id = '), expect.stringContaining("FOR UPDATE")]),
      unused.id,
    );
    expect(tx.$queryRaw).toHaveBeenCalledBefore(tx.questionnaireSubmission.count);
    expect(tx.$queryRaw).toHaveBeenCalledBefore(tx.interventionRecord.count);
    expect(tx.questionnaireSubmission.count).toHaveBeenCalledExactlyOnceWith({ where: { participantId: unused.id } });
    expect(tx.interventionRecord.count).toHaveBeenCalledExactlyOnceWith({ where: { participantId: unused.id } });
    expect(tx.participant.delete).toHaveBeenCalledExactlyOnceWith({ where: { id: unused.id } });
  });

  it("returns 404 for a missing participant", async () => {
    tx.$queryRaw.mockResolvedValue([]);

    const deletion = deleteParticipant("missing");
    await expect(deletion).rejects.toThrow(HttpError);
    await expect(deletion).rejects.toMatchObject({ status: 404 });
    expect(tx.participant.delete).not.toHaveBeenCalled();
  });

  it.each([
    { submissionCount: 1, interventionCount: 0 },
    { submissionCount: 0, interventionCount: 1 },
  ])("returns 409 when either record table is nonempty (%j)", async (counts) => {
    const participant = { id: "blocked", code: "G1-BLOCKED" };
    tx.$queryRaw.mockResolvedValue([participant]);
    tx.questionnaireSubmission.count.mockResolvedValue(counts.submissionCount);
    tx.interventionRecord.count.mockResolvedValue(counts.interventionCount);

    const deletion = deleteParticipant(participant.id);
    await expect(deletion).rejects.toThrow(HttpError);
    await expect(deletion).rejects.toMatchObject({ status: 409, details: counts });
    expect(tx.questionnaireSubmission.count).toHaveBeenCalledExactlyOnceWith({ where: { participantId: participant.id } });
    expect(tx.interventionRecord.count).toHaveBeenCalledExactlyOnceWith({ where: { participantId: participant.id } });
    expect(tx.participant.delete).not.toHaveBeenCalled();
  });
});

describe("deleteParticipantsBatch", () => {
  it("deletes only unused IDs and reports both types of blockers and missing IDs", async () => {
    tx.$queryRaw.mockResolvedValue([
      { id: "has-interventions", code: "G1-INTERVENTIONS" },
      { id: "has-submissions", code: "G1-SUBMISSIONS" },
      { id: "unused", code: "G1-UNUSED" },
    ]);
    tx.questionnaireSubmission.groupBy.mockResolvedValue([{ participantId: "has-submissions", _count: { _all: 2 } }]);
    tx.interventionRecord.groupBy.mockResolvedValue([{ participantId: "has-interventions", _count: { _all: 1 } }]);

    await expect(deleteParticipantsBatch([
      "unused", "has-submissions", "missing", "has-interventions", "unused", "missing",
    ])).resolves.toEqual({
      deletedCount: 1,
      deletedIds: ["unused"],
      deletedCodes: ["G1-UNUSED"],
      blocked: [
        { id: "has-interventions", code: "G1-INTERVENTIONS", submissionCount: 0, interventionCount: 1, reason: "已有施测或干预记录，不可删除" },
        { id: "has-submissions", code: "G1-SUBMISSIONS", submissionCount: 2, interventionCount: 0, reason: "已有施测或干预记录，不可删除" },
      ],
      missingIds: ["missing"],
    });

    expect(tx.$queryRaw).toHaveBeenCalledExactlyOnceWith(
      expect.arrayContaining([expect.stringContaining("ORDER BY id FOR UPDATE")]),
      expect.objectContaining({ values: ["unused", "has-submissions", "missing", "has-interventions"] }),
    );
    const groupBy = {
      by: ["participantId"],
      where: { participantId: { in: ["has-interventions", "has-submissions", "unused"] } },
      _count: { _all: true },
    };
    expect(tx.questionnaireSubmission.groupBy).toHaveBeenCalledExactlyOnceWith(groupBy);
    expect(tx.interventionRecord.groupBy).toHaveBeenCalledExactlyOnceWith(groupBy);
    expect(tx.participant.deleteMany).toHaveBeenCalledExactlyOnceWith({ where: { id: { in: ["unused"] } } });
    expect(tx.participant.delete).not.toHaveBeenCalled();
  });

  it("returns only deduplicated missing IDs when no participants match", async () => {
    tx.$queryRaw.mockResolvedValue([]);

    await expect(deleteParticipantsBatch(["missing", "missing"])).resolves.toEqual({
      deletedCount: 0, deletedIds: [], deletedCodes: [], blocked: [], missingIds: ["missing"],
    });
    expect(tx.questionnaireSubmission.groupBy).not.toHaveBeenCalled();
    expect(tx.interventionRecord.groupBy).not.toHaveBeenCalled();
    expect(tx.participant.deleteMany).not.toHaveBeenCalled();
  });
});

describe("updateParticipantsStatusBatch", () => {
  it("deactivates matching IDs and clears both session fields", async () => {
    db.participant.updateMany.mockResolvedValue({ count: 1 });

    await expect(updateParticipantsStatusBatch(["p-1", "p-1", "missing"], false)).resolves.toEqual({ updatedCount: 1 });
    expect(db.participant.updateMany).toHaveBeenCalledExactlyOnceWith({
      where: { id: { in: ["p-1", "missing"] } },
      data: { isActive: false, activeSessionToken: null, activeSessionLastSeenAt: null },
    });
  });

  it("activates matching IDs without changing session fields", async () => {
    db.participant.updateMany.mockResolvedValue({ count: 1 });

    await expect(updateParticipantsStatusBatch(["p-1"], true)).resolves.toEqual({ updatedCount: 1 });
    expect(db.participant.updateMany).toHaveBeenCalledExactlyOnceWith({
      where: { id: { in: ["p-1"] } },
      data: { isActive: true },
    });
  });
});
