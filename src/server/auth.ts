import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { cookies } from "next/headers";
import { db } from "./db";

const PARTICIPANT_COOKIE = "study_participant_session";
const ADMIN_COOKIE = "study_admin_session";
const PARTICIPANT_TTL_MS = 30 * 60 * 1000;

export function hasActiveParticipantSession(
  participant: { isActive: boolean; activeSessionToken: string | null; activeSessionLastSeenAt: Date | null },
  now: Date,
) {
  const { isActive, activeSessionToken, activeSessionLastSeenAt } = participant;
  return isActive && Boolean(activeSessionToken && activeSessionLastSeenAt &&
    now.getTime() - activeSessionLastSeenAt.getTime() <= PARTICIPANT_TTL_MS);
}

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
} as const;

const participantSelect = {
  id: true,
  code: true,
  group: true,
  batchId: true,
  batch: { select: { code: true, name: true, requireOnlineConsent: true } },
} satisfies Prisma.ParticipantSelect;

export type ParticipantIdentity = Prisma.ParticipantGetPayload<{
  select: typeof participantSelect;
}>;
export type ParticipantSession = { participantId: string; token: string };
type SessionCookieName = typeof PARTICIPANT_COOKIE | typeof ADMIN_COOKIE;
type CookieStore = Awaited<ReturnType<typeof cookies>>;

type ParticipantLoginResult =
  | { ok: true; participant: ParticipantIdentity }
  | { ok: false; status: 401 | 409; message: string };

type AdminLoginResult =
  | { ok: true }
  | { ok: false; status: 401; message: string };

function sign(name: SessionCookieName, payload: string) {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is required");

  return createHmac("sha256", secret).update(`${name}:${payload}`).digest("base64url");
}

function signedCookie(name: SessionCookieName, payload: string) {
  return `${payload}.${sign(name, payload)}`;
}

function readSignedCookie(name: SessionCookieName, value: string | undefined) {
  if (!value) return null;

  const separator = value.lastIndexOf(".");
  if (separator < 1) return null;

  const payload = value.slice(0, separator);
  const signature = Buffer.from(value.slice(separator + 1));
  const expected = Buffer.from(sign(name, payload));
  return signature.length === expected.length && timingSafeEqual(signature, expected)
    ? payload
    : null;
}

function readParticipantCookie(store: CookieStore): ParticipantSession | null {
  const payload = readSignedCookie(PARTICIPANT_COOKIE, store.get(PARTICIPANT_COOKIE)?.value);
  if (!payload) return null;

  const [participantId, token, extra] = payload.split(".");
  return participantId && token && extra === undefined ? { participantId, token } : null;
}

function activeSessionWhere(session: ParticipantSession, now: Date) {
  return {
    id: session.participantId,
    isActive: true,
    activeSessionToken: session.token,
    activeSessionLastSeenAt: { gte: new Date(now.getTime() - PARTICIPANT_TTL_MS) },
  } satisfies Prisma.ParticipantWhereInput;
}

// Verifies the signed cookie only; callers must still validate the session against the database.
export async function getParticipantCookieSession() {
  return readParticipantCookie(await cookies());
}

export async function refreshParticipantSession(session: ParticipantSession, client: Prisma.TransactionClient = db) {
  const now = new Date();
  const [participant] = await client.participant.updateManyAndReturn({
    where: activeSessionWhere(session, now),
    data: { activeSessionLastSeenAt: now },
    select: participantSelect,
  });

  return participant ?? null;
}

// Call from a Route Handler or Server Action, where cookies can be mutated.
export async function loginParticipant(code: string): Promise<ParticipantLoginResult> {
  const account = await db.participant.findUnique({
    where: { code: code.trim().toUpperCase() },
    select: { id: true, isActive: true },
  });
  if (!account?.isActive) {
    return { ok: false, status: 401, message: "被试编号无效或未启用" };
  }

  const store = await cookies();
  const existing = readParticipantCookie(store);
  if (existing?.participantId === account.id) {
    const participant = await refreshParticipantSession(existing);
    if (participant) return { ok: true, participant };
  }

  const token = randomUUID();
  const value = signedCookie(PARTICIPANT_COOKIE, `${account.id}.${token}`);
  const now = new Date();

  // PostgreSQL rechecks the predicate when concurrent updates contend for the same row.
  const [participant] = await db.participant.updateManyAndReturn({
    where: {
      id: account.id,
      isActive: true,
      OR: [
        { activeSessionToken: null },
        { activeSessionLastSeenAt: null },
        { activeSessionLastSeenAt: { lt: new Date(now.getTime() - PARTICIPANT_TTL_MS) } },
      ],
    },
    data: { activeSessionToken: token, activeSessionLastSeenAt: now },
    select: participantSelect,
  });

  if (!participant) {
    return {
      ok: false,
      status: 409,
      message: "该编号正在其他设备登录使用中，如需切换设备请联系主试在管理端释放会话",
    };
  }

  store.set(PARTICIPANT_COOKIE, value, cookieOptions);
  return { ok: true, participant };
}

export async function getParticipantSession(client: Prisma.TransactionClient = db) {
  const session = readParticipantCookie(await cookies());
  return session ? refreshParticipantSession(session, client) : null;
}

// Read-only check for SSR, where Next.js prefetches must not extend the session.
export async function peekParticipantSession(): Promise<ParticipantIdentity | null> {
  const session = await getParticipantCookieSession();
  if (!session) return null;
  return db.participant.findFirst({ where: activeSessionWhere(session, new Date()), select: participantSelect });
}

export async function logoutParticipant() {
  const store = await cookies();
  const session = readParticipantCookie(store);
  if (session) {
    await db.participant.updateMany({
      where: { id: session.participantId, activeSessionToken: session.token },
      data: { activeSessionToken: null, activeSessionLastSeenAt: null },
    });
  }
  store.set(PARTICIPANT_COOKIE, "", { ...cookieOptions, maxAge: 0 });
}

export async function loginAdmin(passcode: string): Promise<AdminLoginResult> {
  const expected = process.env.ADMIN_PASSCODE;
  if (!expected) throw new Error("ADMIN_PASSCODE is required");

  const suppliedHash = createHash("sha256").update(passcode).digest();
  const expectedHash = createHash("sha256").update(expected).digest();
  if (!timingSafeEqual(suppliedHash, expectedHash)) {
    return { ok: false, status: 401, message: "管理端口令错误" };
  }

  const store = await cookies();
  store.set(ADMIN_COOKIE, signedCookie(ADMIN_COOKIE, randomUUID()), cookieOptions);
  return { ok: true };
}

export async function hasAdminSession() {
  const store = await cookies();
  return readSignedCookie(ADMIN_COOKIE, store.get(ADMIN_COOKIE)?.value) !== null;
}

export async function logoutAdmin() {
  const store = await cookies();
  store.set(ADMIN_COOKIE, "", { ...cookieOptions, maxAge: 0 });
}
