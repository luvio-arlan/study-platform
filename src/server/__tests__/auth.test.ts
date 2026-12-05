import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { hasAdminSession, loginAdmin, loginParticipant, logoutAdmin, logoutParticipant } from "../auth";

const { jar, participant } = vi.hoisted(() => ({
  jar: new Map<string, string>(),
  participant: { findUnique: vi.fn(), updateManyAndReturn: vi.fn(), updateMany: vi.fn() },
}));
vi.mock("next/headers", () => ({ cookies: async () => ({
  get: (name: string) => ({ value: jar.get(name) }),
  set: (name: string, value: string) => jar.set(name, value),
}) }));
vi.mock("../db", () => ({ db: { participant, $transaction: (work: (tx: { participant: typeof participant }) => unknown) => work({ participant }) } }));

beforeEach(() => {
  vi.resetAllMocks();
  jar.clear();
  vi.stubEnv("SESSION_SECRET", "session-test-secret");
  vi.stubEnv("ADMIN_PASSCODE", "current");
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

it("rejects expired, passcode-rotated and replayed logged-out admin cookies", async () => {
  vi.useFakeTimers();
  await loginAdmin("current");
  const name = "study_admin_session";
  const original = jar.get(name)!;
  expect(await hasAdminSession()).toBe(true);
  vi.stubEnv("ADMIN_PASSCODE", "rotated");
  expect(await hasAdminSession()).toBe(false);
  vi.stubEnv("ADMIN_PASSCODE", "current");
  await logoutAdmin();
  jar.set(name, original);
  expect(await hasAdminSession()).toBe(false);
  await loginAdmin("current");
  vi.advanceTimersByTime(12 * 3600000);
  expect(await hasAdminSession()).toBe(false);
});

it("releases the old token only after a successful switch and clears cookies on logout failure", async () => {
  participant.findUnique.mockResolvedValueOnce({ id: "A", isActive: true }).mockResolvedValue({ id: "B", isActive: true });
  participant.updateManyAndReturn.mockResolvedValueOnce([{ id: "A" }]).mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: "B" }]);
  await loginParticipant("A");
  const name = "study_participant_session";
  const oldCookie = jar.get(name)!;
  expect(await loginParticipant("B")).toMatchObject({ status: 409 });
  expect(jar.get(name)).toBe(oldCookie);
  expect(participant.updateMany).not.toHaveBeenCalled();
  expect(await loginParticipant("B")).toMatchObject({ ok: true });
  expect(participant.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "A", activeSessionToken: oldCookie.split(".")[1] } }));
  participant.updateMany.mockRejectedValue(new Error("offline"));
  await expect(logoutParticipant()).rejects.toThrow("offline");
  expect(jar.get(name)).toBe("");
});
