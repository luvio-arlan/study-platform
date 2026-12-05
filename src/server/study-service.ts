import { Prisma, type ParticipantGroup, type PlatformConfig, type QuestionnaireType } from "@prisma/client";
import {
  buildDetailsCsv,
  buildExportJson,
  buildSummaryCsv,
  type ExportDataset,
  type ExportSubmissionRecord,
} from "@/domain/export";
import { DEFAULT_FORMAL_SESSION_ORDER, DEFAULT_PILOT_SESSION_ORDER } from "@/domain/scales";
import {
  scoreLongQuestionnaire,
  scoreShortQuestionnaire,
  validateLongAnswers,
  validateShortAnswers,
} from "@/domain/scoring";
import {
  assertCanOpenOrSubmitStep,
  computeParticipantProgress,
  formatShanghaiIso,
  formatShanghaiTime,
  StepAccessError,
} from "@/domain/state-machine";
import {
  getParticipantCookieSession,
  hasActiveParticipantSession,
  hasAdminSession,
  peekParticipantSession,
  refreshParticipantSession,
} from "./auth";
import { assertParticipantConsented, isConsentRequiredForParticipant } from "./consent-service";
import { db } from "./db";
import { HttpError } from "./http";
import { buildQingxinInterventionUrl } from "./qingxin-link";

const CONFIG_ID = "singleton";
const participantRecords = {
  batch: true,
  questionnaireSubmissions: { orderBy: [{ openedAt: "asc" }, { id: "asc" }] },
  interventionRecords: { orderBy: [{ enteredAt: "asc" }, { id: "asc" }] },
} satisfies Prisma.ParticipantInclude;
// Both the admin overview and summary exports omit raw answers.
const adminOverviewRecords = {
  ...participantRecords,
  questionnaireSubmissions: { ...participantRecords.questionnaireSubmissions, omit: { answersJson: true } },
} satisfies Prisma.ParticipantInclude;

type ParticipantWithRecords = Prisma.ParticipantGetPayload<{ include: typeof participantRecords }>;
type OverviewParticipant = Prisma.ParticipantGetPayload<{ include: typeof adminOverviewRecords }>;
type ParticipantIdentity = Pick<ParticipantWithRecords, "id" | "code" | "group"> & {
  batch: { code: string; name: string };
};
type ConfigValues = ExportDataset["config"];
type QuestionnaireStep = { type: QuestionnaireType; sessionNumber?: number };

export function participantIdentity(participant: ParticipantIdentity) {
  const { id, code, group, batch } = participant;
  return { id, code, group, batchCode: batch.code, batchName: batch.name };
}

function configValues(config: PlatformConfig): ConfigValues {
  const { group1Url, group2Url, group3MinWaitSeconds, anomalyThresholdMinutes, anomalyMode } = config;
  return { group1Url, group2Url, group3MinWaitSeconds, anomalyThresholdMinutes, anomalyMode };
}

async function ensurePlatformConfig(client: Prisma.TransactionClient = db) {
  const where = { id: CONFIG_ID };
  const existing = await client.platformConfig.findUnique({ where });
  if (existing) return existing;

  await client.platformConfig.createMany({ data: where, skipDuplicates: true });
  return client.platformConfig.findUniqueOrThrow({ where });
}

async function withBatchWrite<T>(work: (tx: Prisma.TransactionClient) => Promise<T>) {
  await ensurePlatformConfig();
  return db.$transaction(async (tx) => {
    // The singleton row serializes initial batch creation and changes to the default batch.
    await tx.$queryRaw`SELECT id FROM "PlatformConfig" WHERE id = ${CONFIG_ID} FOR UPDATE`;
    return work(tx);
  });
}

const initialBatches = [
  { code: "PILOT", name: "预实验批次", sessionOrder: [...DEFAULT_PILOT_SESSION_ORDER], isDefault: true },
  { code: "FORMAL", name: "正式研究批次", sessionOrder: [...DEFAULT_FORMAL_SESSION_ORDER], isDefault: false },
];
const initialBatchCodes = initialBatches.map(({ code }) => code);

function hasDefaultBatches(batches: readonly { code: string }[]) {
  return initialBatchCodes.every((code) => batches.some((batch) => batch.code === code));
}

async function ensureDefaultBatches() {
  if (await db.batch.count({ where: { code: { in: initialBatchCodes } } }) === initialBatchCodes.length) return;
  await createDefaultBatches();
}

async function createDefaultBatches() {
  await withBatchWrite(async (tx) => {
    const hasDefault = await tx.batch.count({ where: { isDefault: true } }) > 0;
    await tx.batch.createMany({
      data: initialBatches.map((batch) => ({ ...batch, isDefault: batch.isDefault && !hasDefault })),
      skipDuplicates: true,
    });
  });
}

function findBatches() {
  return db.batch.findMany({ orderBy: [{ isDefault: "desc" }, { code: "asc" }] });
}

export async function loadPlatformSettings() {
  const [config, batches] = await Promise.all([ensurePlatformConfig(), findBatches()]);
  if (hasDefaultBatches(batches)) return { config, batches };

  await createDefaultBatches();
  return { config, batches: await findBatches() };
}

function participantProgress(participant: OverviewParticipant, config: PlatformConfig, now: Date) {
  return computeParticipantProgress({
    batchSessionOrder: participant.batch.sessionOrder,
    followUpOpenAt: participant.batch.followUpOpenAt,
    group3PostTestOpenAt: participant.batch.group3PostTestOpenAt,
    dailyUnlockEnabled: participant.batch.dailyUnlockEnabled,
    now,
    submissions: participant.questionnaireSubmissions.map((record) => ({ ...record, stepType: record.type })),
    interventions: participant.interventionRecords,
    group: participant.group,
    config,
  });
}

type StudyContext = {
  tx: Prisma.TransactionClient;
  participant: ParticipantWithRecords;
  config: PlatformConfig;
  now: Date;
  progress: ReturnType<typeof participantProgress>;
};

async function withParticipantStudy<T>(work: (context: StudyContext) => T | Promise<T>) {
  const cookieSession = await getParticipantCookieSession();
  if (!cookieSession) throw new HttpError("请先登录", 401);

  const result = await db.$transaction(async (tx) => {
    // Refreshing the session locks the participant until the step has been checked and written.
    const session = await refreshParticipantSession(cookieSession, tx);
    if (!session) throw new HttpError("请先登录", 401);

    const [participant, config] = await Promise.all([
      tx.participant.findUniqueOrThrow({ where: { id: session.id }, include: participantRecords }),
      ensurePlatformConfig(tx),
    ]);
    const now = new Date();
    const progress = participantProgress(participant, config, now);
    try {
      return { data: await work({ tx, participant, config, now, progress }) };
    } catch (error) {
      // Commit the session refresh even when an authenticated request fails validation.
      if (error instanceof HttpError || error instanceof StepAccessError) return { error };
      throw error;
    }
  });

  if (result.error) throw result.error;
  return result.data;
}

async function progressResponse(tx: Prisma.TransactionClient, participant: OverviewParticipant, config: PlatformConfig, progress: StudyContext["progress"]) {
  return {
    participant: participantIdentity(participant),
    config: configValues(config),
    progress,
    consentRequired: await isConsentRequiredForParticipant(participant, tx),
  };
}

export function loadParticipantProgress() {
  return withParticipantStudy(({ tx, participant, config, progress }) => progressResponse(tx, participant, config, progress));
}

export async function loadParticipantProgressForSsr() {
  const session = await peekParticipantSession();
  if (!session) return null;
  const [participant, config] = await Promise.all([
    db.participant.findUnique({ where: { id: session.id }, include: adminOverviewRecords }),
    db.platformConfig.findUniqueOrThrow({ where: { id: CONFIG_ID } }),
  ]);
  return participant && progressResponse(db, participant, config, participantProgress(participant, config, new Date()));
}

function nextAttemptNumber(records: readonly { attemptNumber: number }[]) {
  return records.reduce((max, record) => Math.max(max, record.attemptNumber), 0) + 1;
}

function questionnaireAttempt({ participant, progress }: StudyContext, step: QuestionnaireStep & { submissionId?: string }, action: "OPEN" | "SUBMIT") {
  const { type } = step;
  const sessionNumber = type === "SESSION_PRE" || type === "SESSION_POST" ? step.sessionNumber ?? null : null;
  const attempts = participant.questionnaireSubmissions.filter((record) => (
    record.type === type && record.sessionNumber === sessionNumber
  ));
  const draft = attempts.findLast((record) => !record.isVoided && !record.submittedAt);
  if (action === "SUBMIT" && (!draft || (step.submissionId !== undefined && draft.id !== step.submissionId))) {
    throw new HttpError("当前问卷草稿已失效或已被作废，请刷新页面重新打开", 409);
  }
  assertCanOpenOrSubmitStep({
    progress,
    stepType: type,
    sessionNumber: step.sessionNumber,
    action,
    group: participant.group,
  });
  return { attempts, draft, type, sessionNumber };
}

export function openQuestionnaire(step: QuestionnaireStep) {
  return withParticipantStudy(async (context) => {
    const { tx, participant, now } = context;
    await assertParticipantConsented(participant, tx);
    const { attempts, draft, type, sessionNumber } = questionnaireAttempt(context, step, "OPEN");
    const submission = draft ?? await tx.questionnaireSubmission.create({
      data: { participantId: participant.id, type, sessionNumber, openedAt: now, attemptNumber: nextAttemptNumber(attempts) },
    });
    return {
      submissionId: submission.id,
      type,
      sessionNumber,
      openedAt: formatShanghaiIso(submission.openedAt),
      openedAtShanghai: formatShanghaiTime(submission.openedAt),
      participant: participantIdentity(participant),
    };
  });
}

export function submitQuestionnaire(step: QuestionnaireStep & { answers: unknown; submissionId?: string }) {
  return withParticipantStudy(async (context) => {
    const { tx, participant, now } = context;
    await assertParticipantConsented(participant, tx);
    const { draft, type } = questionnaireAttempt(context, step, "SUBMIT");
    const isShort = type === "SESSION_PRE" || type === "SESSION_POST";
    const validation = isShort ? validateShortAnswers(step.answers) : validateLongAnswers(step.answers);
    if (!validation.success) {
      const fieldErrors: Record<string, string> = {};
      for (const { itemId, message } of validation.invalidItems) {
        fieldErrors[itemId] ??= message;
      }
      throw new HttpError("请检查问卷作答", 400, { missingIds: validation.missingItemIds, fieldErrors });
    }

    const scores = isShort ? scoreShortQuestionnaire(validation.data) : scoreLongQuestionnaire(validation.data);
    const data = { submittedAt: now, answersJson: JSON.stringify(validation.data), scoresJson: JSON.stringify(scores) };
    const submission = await tx.questionnaireSubmission.update({ where: { id: draft!.id }, data });

    return { submissionId: submission.id, submittedAt: formatShanghaiIso(now), submittedAtShanghai: formatShanghaiTime(now), scores };
  });
}

function interventionAttempt(context: StudyContext, sessionNumber: number, action: "OPEN" | "SUBMIT", recordId?: string) {
  const { participant, progress, config, now } = context;
  const attempts = participant.interventionRecords.filter((record) => record.sessionNumber === sessionNumber);
  const pending = attempts.findLast((record) => !record.isVoided && !record.completedAt);
  if (recordId !== undefined && pending?.id !== recordId) {
    throw new HttpError("当前干预记录已失效或已被作废，请刷新页面重试", 409);
  }
  assertCanOpenOrSubmitStep({
    progress, stepType: "INTERVENTION", sessionNumber, action, group: participant.group,
    interventionEnteredAt: pending?.enteredAt, group3MinWaitSeconds: config.group3MinWaitSeconds, now,
  });
  return { attempts, pending };
}

export function enterIntervention(sessionNumber: number) {
  return withParticipantStudy(async (context) => {
    const { tx, participant, config, now } = context;
    await assertParticipantConsented(participant, tx);
    const { attempts, pending } = interventionAttempt(context, sessionNumber, "OPEN");
    const record = pending ?? await tx.interventionRecord.create({
      data: { participantId: participant.id, sessionNumber, enteredAt: now, attemptNumber: nextAttemptNumber(attempts) },
    });
    const urls = {
      G1: config.group1Url,
      G2: buildQingxinInterventionUrl({
        baseUrl: config.group2Url,
        participantCode: participant.code,
        sessionNumber,
        sessionOrder: participant.batch.sessionOrder,
        secret: process.env.QINGXIN_LINK_SECRET,
      }),
      G3: null,
    };
    return {
      recordId: record.id,
      sessionNumber,
      group: participant.group,
      enteredAt: formatShanghaiIso(record.enteredAt),
      enteredAtShanghai: formatShanghaiTime(record.enteredAt),
      externalClickedAt: record.externalClickedAt ? formatShanghaiIso(record.externalClickedAt) : null,
      externalUrl: urls[participant.group],
      theraissistAccount: participant.group === "G1" ? participant.theraissistAccount : null,
      group3MinWaitSeconds: config.group3MinWaitSeconds,
      participant: participantIdentity(participant),
    };
  });
}

export function clickInterventionExternal(sessionNumber: number, recordId?: string) {
  return withParticipantStudy(async (context) => {
    const { tx, participant, now } = context;
    await assertParticipantConsented(participant, tx);
    const { pending } = interventionAttempt(context, sessionNumber, "OPEN", recordId);
    if (!pending) throw new HttpError("请先进入干预页面", 400);
    if (participant.group === "G3") throw new HttpError("当前组别没有外部干预链接", 400);

    if (!pending.externalClickedAt) {
      await tx.interventionRecord.update({ where: { id: pending.id }, data: { externalClickedAt: now } });
    }
    return { ok: true, externalClickedAt: formatShanghaiIso(pending.externalClickedAt ?? now) };
  });
}

export function completeIntervention(sessionNumber: number, recordId?: string) {
  return withParticipantStudy(async (context) => {
    const { tx, participant, now } = context;
    await assertParticipantConsented(participant, tx);
    const { pending } = interventionAttempt(context, sessionNumber, "SUBMIT", recordId);
    if (!pending) throw new HttpError("请先进入干预页面", 400);
    if (participant.group !== "G3" && !pending.externalClickedAt) {
      throw new HttpError("请先点击打开外部干预链接", 400);
    }

    await tx.interventionRecord.update({ where: { id: pending.id }, data: { completedAt: now } });
    return { ok: true, completedAt: formatShanghaiIso(now), completedAtShanghai: formatShanghaiTime(now) };
  });
}

const adminParticipantSelect = {
  id: true,
  code: true,
  group: true,
  batchId: true,
  batch: { select: { code: true, name: true } },
  isActive: true,
  theraissistAccount: true,
  notes: true,
  activeSessionLastSeenAt: true,
} satisfies Prisma.ParticipantSelect;

type AdminParticipant = Prisma.ParticipantGetPayload<{ select: typeof adminParticipantSelect }>;

function adminParticipantFields(participant: AdminParticipant) {
  return {
    ...participantIdentity(participant),
    batchId: participant.batchId,
    isActive: participant.isActive,
    theraissistAccount: participant.theraissistAccount,
    notes: participant.notes,
    activeSessionLastSeenAt: participant.activeSessionLastSeenAt ? formatShanghaiIso(participant.activeSessionLastSeenAt) : null,
    activeSessionLastSeenShanghai: participant.activeSessionLastSeenAt ? formatShanghaiTime(participant.activeSessionLastSeenAt) : null,
  };
}

function parseScores(scoresJson: string | null) {
  return scoresJson ? JSON.parse(scoresJson) : null;
}

function exportSubmission(record: OverviewParticipant["questionnaireSubmissions"][number] & { answersJson?: string | null }): ExportSubmissionRecord {
  return {
    id: record.id,
    participantId: record.participantId,
    stepType: record.type,
    sessionNumber: record.sessionNumber,
    openedAt: record.openedAt,
    submittedAt: record.submittedAt,
    answers: record.answersJson ? JSON.parse(record.answersJson) : {},
    scores: parseScores(record.scoresJson),
    isVoided: record.isVoided,
    voidReason: record.voidReason,
    voidedAt: record.voidedAt,
  };
}

function adminParticipantRow(
  participant: OverviewParticipant,
  config: PlatformConfig,
  now: Date,
  consentedCodes: ReadonlySet<string>,
) {
  const progress = participantProgress(participant, config, now);
  const sessionTimings = progress.sessions.map(({ sessionNumber, theme, timing }) => ({ sessionNumber, theme, timing }));
  const anomalyCount = sessionTimings.filter(({ timing }) => timing.isAnomaly).length;
  const hasConsentRecord = consentedCodes.has(participant.code);

  return {
    ...adminParticipantFields(participant),
    recordCount: participant.questionnaireSubmissions.length + participant.interventionRecords.length,
    canDelete:
      participant.questionnaireSubmissions.length === 0 &&
      participant.interventionRecords.length === 0 &&
      !hasConsentRecord,
    hasActiveSession: hasActiveParticipantSession(participant, now),
    hasAnomaly: progress.hasAnyTimingAnomaly,
    anomalyCount,
    progress,
    submissions: participant.questionnaireSubmissions.map((record) => ({
      ...record,
      stepType: record.type,
      scores: parseScores(record.scoresJson),
      openedAtShanghai: formatShanghaiTime(record.openedAt),
      submittedAtShanghai: record.submittedAt ? formatShanghaiTime(record.submittedAt) : null,
      voidedAtShanghai: record.voidedAt ? formatShanghaiTime(record.voidedAt) : null,
    })),
    interventions: participant.interventionRecords.map((record) => ({
      ...record,
      enteredAtShanghai: formatShanghaiTime(record.enteredAt),
      externalClickedAtShanghai: record.externalClickedAt ? formatShanghaiTime(record.externalClickedAt) : null,
      completedAtShanghai: record.completedAt ? formatShanghaiTime(record.completedAt) : null,
      voidedAtShanghai: record.voidedAt ? formatShanghaiTime(record.voidedAt) : null,
    })),
    sessionTimings,
  };
}

export type AdminParticipantRow = ReturnType<typeof adminParticipantRow>;

export async function buildAdminOverview(filters: {
  batchId?: string;
  group?: ParticipantGroup;
  search?: string;
  onlyAnomalies?: boolean;
}) {
  const { batchId, group, search, onlyAnomalies } = filters;
  const [{ config, batches }, records, consentRecords] = await Promise.all([
    loadPlatformSettings(),
    db.participant.findMany({
      where: {
        batchId,
        group,
        OR: search ? [
          { code: { contains: search, mode: "insensitive" } },
          { theraissistAccount: { contains: search, mode: "insensitive" } },
          { notes: { contains: search, mode: "insensitive" } },
        ] : undefined,
      },
      include: adminOverviewRecords,
      orderBy: { code: "asc" },
    }),
    db.consentRecord.findMany({ select: { participantCode: true } }),
  ]);
  const consentedCodes = new Set(consentRecords.map((record) => record.participantCode));
  const now = new Date();
  const participants = records.map((record) => adminParticipantRow(record, config, now, consentedCodes))
    .filter((participant) => !onlyAnomalies || participant.hasAnomaly);

  return {
    config,
    batches,
    stats: {
      totalParticipants: participants.length,
      activeSessionsCount: participants.filter((p) => p.hasActiveSession).length,
      completedBaselineCount: participants.filter((p) => p.progress.baseline.status === "COMPLETED").length,
      completedPostTestCount: participants.filter((p) => p.progress.postTest.status === "COMPLETED").length,
      anomalyParticipantCount: participants.filter((p) => p.hasAnomaly).length,
      totalAnomalySessions: participants.reduce((total, p) => total + p.anomalyCount, 0),
    },
    participants,
  };
}

type Jsonify<T> = T extends Date
  ? string
  : T extends readonly (infer Item)[]
    ? Jsonify<Item>[]
    : T extends object
      ? { [Key in keyof T]: Jsonify<T[Key]> }
      : T;

// Mirrors the JSON produced by /api/admin/overview so server-rendered data hydrates like fetched data.
function toJsonSafe<T>(value: T): Jsonify<T> {
  return JSON.parse(JSON.stringify(value));
}

export async function loadAdminOverviewForSsr(filters: Parameters<typeof buildAdminOverview>[0] = {}) {
  if (!await hasAdminSession()) return null;
  return toJsonSafe(await buildAdminOverview(filters));
}

export function createParticipants(
  batchId: string,
  items: { code: string; group: ParticipantGroup; theraissistAccount?: string | null; notes?: string }[],
) {
  return db.$transaction(async (tx) => {
    await tx.batch.findUniqueOrThrow({ where: { id: batchId }, select: { id: true } });
    const created = await tx.participant.createManyAndReturn({
      data: items.map((item) => ({
        ...item,
        code: item.code.trim().toUpperCase(),
        theraissistAccount: item.group === "G1" ? (item.theraissistAccount?.trim() || null) : null,
        batchId,
      })),
      skipDuplicates: true,
      select: adminParticipantSelect,
    });
    const byCode = new Map(created.map((participant) => [participant.code, participant]));
    const skippedCodes: string[] = [];
    const participants = [];
    for (const item of items) {
      const code = item.code.trim().toUpperCase();
      const participant = byCode.get(code);
      if (participant) {
        participants.push(adminParticipantFields(participant));
        byCode.delete(code);
      } else {
        skippedCodes.push(code);
      }
    }
    return { createdCount: participants.length, skippedCodes, participants };
  });
}

export async function updateParticipant(id: string, changes: {
  isActive?: boolean;
  batchId?: string;
  group?: ParticipantGroup;
  theraissistAccount?: string | null;
  notes?: string;
  releaseSession?: boolean;
}) {
  const { releaseSession, theraissistAccount, ...fields } = changes;
  return db.$transaction(async (tx) => {
    const [existing] = await tx.$queryRaw<{ group: ParticipantGroup }[]>`SELECT "group" FROM "Participant" WHERE id = ${id} FOR UPDATE`;
    if (!existing) throw new HttpError("被试编号不存在", 404);
    const effectiveGroup = changes.group ?? existing.group;
    const participant = await tx.participant.update({
      where: { id },
      data: {
        ...fields,
        theraissistAccount: effectiveGroup !== "G1" ? null : theraissistAccount === undefined ? undefined : theraissistAccount?.trim() || null,
        ...(releaseSession || fields.isActive === false ? { activeSessionToken: null, activeSessionLastSeenAt: null } : {}),
      },
      select: adminParticipantSelect,
    });
    return adminParticipantFields(participant);
  });
}

export async function deleteParticipant(id: string) {
  return db.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<Array<{ id: string; code: string }>>`
      SELECT id, code FROM "Participant" WHERE id = ${id} FOR UPDATE`;
    if (!rows.length) throw new HttpError("被试编号不存在", 404);

    const where = { participantId: id };
    const [submissionCount, interventionCount, consentCount] = await Promise.all([
      tx.questionnaireSubmission.count({ where }),
      tx.interventionRecord.count({ where }),
      tx.consentRecord.count({ where: { participantCode: rows[0].code } }),
    ]);
    if (submissionCount > 0 || interventionCount > 0 || consentCount > 0) {
      throw new HttpError(
        "该编号已有施测、干预或知情同意签署记录，为保证研究数据与伦理审计完整不可删除；如需禁止登录请改用停用。",
        409,
        { submissionCount, interventionCount, consentCount },
      );
    }

    await tx.participant.delete({ where: { id } });
    return { ok: true, deletedId: rows[0].id, deletedCode: rows[0].code };
  });
}

export async function deleteParticipantsBatch(rawIds: readonly string[]) {
  const ids = [...new Set(rawIds)];
  return db.$transaction(async (tx) => {
    const locked = ids.length ? await tx.$queryRaw<Array<{ id: string; code: string }>>`
      SELECT id, code FROM "Participant" WHERE id IN (${Prisma.join(ids)}) ORDER BY id FOR UPDATE` : [];
    const lockedIds = locked.map(({ id }) => id);
    const lockedCodes = locked.map(({ code }) => code);
    const lockedIdSet = new Set(lockedIds);
    const missingIds = ids.filter((id) => !lockedIdSet.has(id));
    if (!locked.length) return { deletedCount: 0, deletedIds: [], deletedCodes: [], blocked: [], missingIds };

    const where = { participantId: { in: lockedIds } };
    const [submissions, interventions, consents] = await Promise.all([
      tx.questionnaireSubmission.groupBy({ by: ["participantId"], where, _count: { _all: true } }),
      tx.interventionRecord.groupBy({ by: ["participantId"], where, _count: { _all: true } }),
      tx.consentRecord.groupBy({
        by: ["participantCode"],
        where: { participantCode: { in: lockedCodes } },
        _count: { _all: true },
      }),
    ]);
    const submissionCounts = new Map(submissions.map(({ participantId, _count }) => [participantId, _count._all]));
    const interventionCounts = new Map(interventions.map(({ participantId, _count }) => [participantId, _count._all]));
    const consentCounts = new Map(consents.map(({ participantCode, _count }) => [participantCode, _count._all]));
    const deletedIds: string[] = [];
    const deletedCodes: string[] = [];
    const blocked: {
      id: string;
      code: string;
      submissionCount: number;
      interventionCount: number;
      consentCount: number;
      reason: string;
    }[] = [];
    for (const { id, code } of locked) {
      const submissionCount = submissionCounts.get(id) ?? 0;
      const interventionCount = interventionCounts.get(id) ?? 0;
      const consentCount = consentCounts.get(code) ?? 0;
      if (submissionCount > 0 || interventionCount > 0 || consentCount > 0) {
        blocked.push({
          id,
          code,
          submissionCount,
          interventionCount,
          consentCount,
          reason:
            submissionCount > 0 || interventionCount > 0
              ? "已有施测或干预记录，不可删除"
              : "已有知情同意签署记录，不可删除",
        });
      } else {
        deletedIds.push(id);
        deletedCodes.push(code);
      }
    }

    if (deletedIds.length) await tx.participant.deleteMany({ where: { id: { in: deletedIds } } });
    return { deletedCount: deletedIds.length, deletedIds, deletedCodes, blocked, missingIds };
  });
}

export async function updateParticipantsStatusBatch(rawIds: readonly string[], isActive: boolean) {
  const ids = [...new Set(rawIds)];
  const result = await db.participant.updateMany({
    where: { id: { in: ids } },
    data: { isActive, ...(isActive ? {} : { activeSessionToken: null, activeSessionLastSeenAt: null }) },
  });
  return { updatedCount: result.count };
}

export async function voidStudyRecord(targetType: "QUESTIONNAIRE" | "INTERVENTION", recordId: string, reason: string) {
  await db.$transaction(async (tx) => {
    const lookup = { where: { id: recordId }, select: { participantId: true } };
    const record = targetType === "QUESTIONNAIRE"
      ? await tx.questionnaireSubmission.findUniqueOrThrow(lookup)
      : await tx.interventionRecord.findUniqueOrThrow(lookup);
    // Coordinate with participant writes so access checks never race against voiding.
    await tx.$queryRaw`SELECT id FROM "Participant" WHERE id = ${record.participantId} FOR UPDATE`;
    const update = {
      where: { id: recordId, isVoided: false },
      data: { isVoided: true, voidedAt: new Date(), voidReason: reason },
    };
    const result = targetType === "QUESTIONNAIRE" ? await tx.questionnaireSubmission.updateMany(update) : await tx.interventionRecord.updateMany(update);
    if (!result.count) {
      const query = { where: { id: recordId }, select: { voidReason: true } };
      const previous = targetType === "QUESTIONNAIRE" ? await tx.questionnaireSubmission.findUniqueOrThrow(query) : await tx.interventionRecord.findUniqueOrThrow(query);
      if (previous.voidReason !== reason) throw new HttpError(`该记录已被作废，原原因：${previous.voidReason}`, 409);
    }
  });
}

export async function updatePlatformConfig(data: Partial<ConfigValues>) {
  await ensurePlatformConfig();
  return db.platformConfig.update({ where: { id: CONFIG_ID }, data });
}

type BatchChanges = {
  name?: string;
  sessionOrder?: number[];
  followUpOpenAt?: Date | null;
  group3PostTestOpenAt?: Date | null;
  isDefault?: boolean;
  requireOnlineConsent?: boolean;
  dailyUnlockEnabled?: boolean;
};

export async function createBatch(data: BatchChanges & { code: string; name: string; sessionOrder: number[] }) {
  await ensureDefaultBatches();
  return withBatchWrite(async (tx) => {
    if (data.isDefault) await tx.batch.updateMany({ where: { isDefault: true }, data: { isDefault: false } });
    return tx.batch.create({ data });
  });
}

export async function updateBatch(id: string, data: BatchChanges) {
  return withBatchWrite(async (tx) => {
    if (data.isDefault) {
      await tx.batch.updateMany({ where: { id: { not: id }, isDefault: true }, data: { isDefault: false } });
    }
    return tx.batch.update({ where: { id }, data });
  });
}

async function loadExportDataset(summaryOnly: boolean, batchId?: string): Promise<ExportDataset> {
  await loadPlatformSettings();
  return db.$transaction(async (tx) => {
    const batches = await tx.batch.findMany({ where: { id: batchId }, orderBy: { code: "asc" } });
    if (batchId && !batches.length) throw new HttpError("批次不存在", 404);
    const participants = await tx.participant.findMany({
      where: { batchId }, include: summaryOnly ? adminOverviewRecords : participantRecords, orderBy: { code: "asc" },
    });
    const config = await tx.platformConfig.findUniqueOrThrow({ where: { id: CONFIG_ID } });
    return {
      exportedAt: new Date(),
      config: configValues(config),
      batches,
      participants: participants.map(({
        id,
        code,
        group,
        batchId,
        isActive,
        theraissistAccount,
        createdAt,
      }) => (
        { id, code, group, batchId, isActive, theraissistAccount, createdAt }
      )),
      submissions: participants.flatMap((p) => p.questionnaireSubmissions.map(exportSubmission)),
      interventions: participants.flatMap((p) => p.interventionRecords),
    };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}

let activeExports = 0;
export async function buildStudyExport(format: "summary-csv" | "details-csv" | "json", batchId?: string) {
  if (activeExports >= 2) throw new HttpError("导出任务繁忙，请稍后重试", 429);
  activeExports++;
  try {
    const dataset = await loadExportDataset(format === "summary-csv", batchId);
    switch (format) {
      case "summary-csv": return buildSummaryCsv(dataset);
      case "details-csv": return buildDetailsCsv(dataset);
      case "json": return buildExportJson(dataset);
    }
  } finally {
    activeExports--;
  }
}
