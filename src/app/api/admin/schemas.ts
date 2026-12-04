import { AnomalyMode, ParticipantGroup } from "@prisma/client";
import { z } from "zod";

const code = z.string().trim().toUpperCase();
const text = z.string().trim().min(1);
const group = z.enum(ParticipantGroup);
const sessionOrder = z.array(z.number().int().min(1).max(8)).min(1).max(8)
  .refine((order) => new Set(order).size === order.length, "节次不可重复");
const nullableDateTime = z.iso.datetime({ offset: true }).transform((value) => new Date(value)).nullable();
const url = z.url({ protocol: /^https?$/ });
const nonnegativeInt = z.number().int().min(0).max(2_147_483_647);

export const overviewQuery = z.object({
  batchId: text.optional(),
  group: group.optional(),
  search: z.string().trim().optional(),
  onlyAnomalies: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
});

export const participantBatch = z.object({
  batchId: text,
  items: z.array(z.object({
    code: code.pipe(z.string().regex(/^G[123]-[A-Z0-9]+$/)),
    group,
    theraissistAccount: z.string().trim().max(64).nullable().optional(),
    notes: z.string().optional(),
  }).refine((item) => item.code.startsWith(`${item.group}-`), {
    path: ["code"], message: "编号前缀必须与组别一致",
  })).min(1).max(500),
});

export const participantBatchDelete = z.object({ ids: z.array(text).min(1).max(500) });

export const participantBatchStatus = z.object({ ids: z.array(text).min(1).max(500), isActive: z.boolean() });

export const participantUpdate = z.object({
  isActive: z.boolean().optional(),
  batchId: text.optional(),
  group: group.optional(),
  theraissistAccount: z.string().trim().max(64).nullable().optional(),
  notes: z.string().optional(),
  releaseSession: z.boolean().optional(),
});

export const voidRequest = z.object({
  targetType: z.enum(["QUESTIONNAIRE", "INTERVENTION"]),
  recordId: text,
  reason: text,
});

export const configUpdate = z.object({
  group1Url: url,
  group2Url: url,
  anomalyThresholdMinutes: nonnegativeInt,
  anomalyMode: z.enum(AnomalyMode),
  group3MinWaitSeconds: nonnegativeInt,
}).partial();

export const batchCreate = z.object({
  code: code.pipe(z.string().regex(/^[A-Z0-9][A-Z0-9_-]*$/)),
  name: text,
  sessionOrder,
  followUpOpenAt: nullableDateTime.optional(),
  group3PostTestOpenAt: nullableDateTime.optional(),
  isDefault: z.boolean().optional(),
  requireOnlineConsent: z.boolean().optional(),
  dailyUnlockEnabled: z.boolean().optional(),
});

export const batchUpdate = batchCreate.omit({ code: true }).partial();

export const exportQuery = z.object({
  format: z.enum(["summary-csv", "details-csv", "json", "consent-csv", "consent-json"]),
  batchId: text.optional(),
});
