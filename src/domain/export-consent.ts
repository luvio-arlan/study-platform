import { buildCsvDocument } from "./export-csv";
import { formatShanghaiIso, formatShanghaiTime } from "./state-machine";

export interface ExportConsentRecord {
  participantCode: string;
  consentVersion: string;
  signedAt: Date | string;
}

export interface ExportConsentDataset {
  exportedAt: Date | string;
  records: readonly ExportConsentRecord[];
}

export interface ExportConsentJsonPayload {
  schemaVersion: "1.0";
  exportedAtShanghai: string;
  exportedAtIso: string;
  note: string;
  totalRecords: number;
  records: Array<{
    participantCode: string;
    signedAtShanghai: string;
    signedAtIso: string;
    consentVersion: string;
  }>;
}

const CONSENT_EXPORT_NOTE =
  "本文件仅包含被试知情同意书电子签署记录（被试编号、服务端签署时间、同意书版本号），按伦理委员会要求与问卷及干预研究数据完全分开存储和导出。";

export function buildConsentCsv(dataset: ExportConsentDataset): string {
  const headers = [
    "participantCode",
    "signedAt_shanghai",
    "signedAt_iso",
    "consentVersion",
  ] as const;

  const rows = dataset.records.map((record) => [
    record.participantCode,
    formatShanghaiTime(record.signedAt),
    formatShanghaiIso(record.signedAt),
    record.consentVersion,
  ]);

  return buildCsvDocument(headers, rows);
}

export function buildConsentJsonObject(
  dataset: ExportConsentDataset,
): ExportConsentJsonPayload {
  return {
    schemaVersion: "1.0",
    exportedAtShanghai: formatShanghaiTime(dataset.exportedAt),
    exportedAtIso: formatShanghaiIso(dataset.exportedAt),
    note: CONSENT_EXPORT_NOTE,
    totalRecords: dataset.records.length,
    records: dataset.records.map((record) => ({
      participantCode: record.participantCode,
      signedAtShanghai: formatShanghaiTime(record.signedAt),
      signedAtIso: formatShanghaiIso(record.signedAt),
      consentVersion: record.consentVersion,
    })),
  };
}

export function buildConsentJson(dataset: ExportConsentDataset): string {
  return JSON.stringify(buildConsentJsonObject(dataset), null, 2);
}
