import { Prisma } from "@prisma/client";
import { CONSENT_VERSION } from "@/domain/consent";
import { buildConsentCsv, buildConsentJson, type ExportConsentDataset } from "@/domain/export";
import { formatShanghaiIso, formatShanghaiTime } from "@/domain/state-machine";
import { getParticipantCookieSession, refreshParticipantSession } from "./auth";
import { db } from "./db";
import { HttpError } from "./http";

type DbClient = Prisma.TransactionClient | typeof db;

type ParticipantConsentTarget = {
  code: string;
  batch: { requireOnlineConsent: boolean };
};

export function findConsentRecordByCode(participantCode: string, client: DbClient = db) {
  return client.consentRecord.findUnique({ where: { participantCode } });
}

export async function isConsentRequiredForParticipant(
  participant: ParticipantConsentTarget,
  client: DbClient = db,
): Promise<boolean> {
  if (!participant.batch.requireOnlineConsent) return false;
  const record = await findConsentRecordByCode(participant.code, client);
  return record?.consentVersion !== CONSENT_VERSION;
}

export async function assertParticipantConsented(
  participant: ParticipantConsentTarget,
  client: DbClient = db,
) {
  if (await isConsentRequiredForParticipant(participant, client)) {
    throw new HttpError("请先阅读并签署被试知情同意书后再继续", 403, { code: "CONSENT_REQUIRED" });
  }
}

export async function loadParticipantConsentState() {
  const cookieSession = await getParticipantCookieSession();
  if (!cookieSession) throw new HttpError("请先登录", 401);

  return db.$transaction(async (tx) => {
    const participant = await refreshParticipantSession(cookieSession, tx);
    if (!participant) throw new HttpError("请先登录", 401);

    const record = await findConsentRecordByCode(participant.code, tx);
    return {
      participant: {
        id: participant.id,
        code: participant.code,
        group: participant.group,
        batchCode: participant.batch.code,
        batchName: participant.batch.name,
      },
      requireOnlineConsent: participant.batch.requireOnlineConsent,
      signed: record?.consentVersion === CONSENT_VERSION,
      consent: record
        ? {
            participantCode: record.participantCode,
            consentVersion: record.consentVersion,
            signedAt: formatShanghaiIso(record.signedAt),
            signedAtShanghai: formatShanghaiTime(record.signedAt),
          }
        : null,
    };
  });
}

export async function loadParticipantConsentStateForSsr() {
  try {
    return await loadParticipantConsentState();
  } catch (error) {
    if (error instanceof HttpError && error.status === 401) return null;
    throw error;
  }
}

export async function signParticipantConsent() {
  const cookieSession = await getParticipantCookieSession();
  if (!cookieSession) throw new HttpError("请先登录", 401);

  return db.$transaction(async (tx) => {
    const participant = await refreshParticipantSession(cookieSession, tx);
    if (!participant) throw new HttpError("请先登录", 401);

    const existing = await findConsentRecordByCode(participant.code, tx);
    const now = new Date();
    const signature = { consentVersion: CONSENT_VERSION, signedAt: now };
    const record = existing?.consentVersion === CONSENT_VERSION ? existing : await tx.consentRecord.upsert({
      where: { participantCode: participant.code },
      create: { participantCode: participant.code, ...signature },
      update: signature,
    });

    return {
      ok: true as const,
      participantCode: record.participantCode,
      consentVersion: record.consentVersion,
      signedAt: formatShanghaiIso(record.signedAt),
      signedAtShanghai: formatShanghaiTime(record.signedAt),
    };
  });
}

export async function buildConsentExport(
  format: "consent-csv" | "consent-json",
  batchId?: string,
) {
  const dataset: ExportConsentDataset = await db.$transaction(
    async (tx) => {
      let participantCodes: string[] | undefined;
      if (batchId) {
        const batch = await tx.batch.findUnique({
          where: { id: batchId },
          select: { id: true },
        });
        if (!batch) throw new HttpError("批次不存在", 404);

        const participants = await tx.participant.findMany({
          where: { batchId },
          select: { code: true },
        });
        participantCodes = participants.map((participant) => participant.code);
      }

      const records =
        participantCodes && participantCodes.length === 0
          ? []
          : await tx.consentRecord.findMany({
              where: participantCodes
                ? { participantCode: { in: participantCodes } }
                : undefined,
              select: {
                participantCode: true,
                consentVersion: true,
                signedAt: true,
              },
              orderBy: [{ signedAt: "asc" }, { participantCode: "asc" }],
            });

      return {
        exportedAt: new Date(),
        records,
      };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
  );

  switch (format) {
    case "consent-csv":
      return buildConsentCsv(dataset);
    case "consent-json":
      return buildConsentJson(dataset);
  }
}
