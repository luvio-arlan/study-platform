# REST API Contract (`study-platform`)

All JSON responses use `jsonOk` / `jsonError` with `Cache-Control: no-store, no-cache, must-revalidate`.
Error body shape: `{ error: string, details?: unknown }`.

## 1. Health
- `GET /api/health` → `200 { ok: true, time: string, shanghaiTime: string, db: "ok" }`

## 2. Participant Auth, Consent & Progress
- `POST /api/auth/login`
  - Body: `{ code: string }` (trimmed, case-insensitive lookup or uppercase normalized)
  - `200 { participant: { id, code, group, batchCode, batchName }, requiresConsent: boolean }`
  - `401` if not found or inactive; `409` if another device holds an active session (<30 min).
- `POST /api/auth/logout` → `200 { ok: true }` (clears cookie & releases activeSessionToken)
- `GET /api/auth/me` → `200 { participant: { id, code, group, batchCode, batchName } | null }`
- `GET /api/study/consent` (requires participant auth, else `401`)
  - `200 { participant: { id, code, group, batchCode, batchName }, requireOnlineConsent: boolean, signed: boolean, consent: { participantCode, consentVersion, signedAt, signedAtShanghai } | null }`
- `POST /api/study/consent` (requires participant auth, else `401`)
  - Body: `{ confirmed: true }`
  - Idempotently creates or returns the standalone `ConsentRecord` (stored separately from research tables by `participantCode`, `consentVersion`, `signedAt = new Date()`).
  - `200 { ok: true, participantCode: string, consentVersion: string, signedAt: string, signedAtShanghai: string }`
- `GET /api/study/progress` (requires participant auth, else `401`)
  - `200 { participant: { id, code, group, batchCode, batchName }, config: { group1Url, group2Url, group3MinWaitSeconds, anomalyThresholdMinutes, anomalyMode }, progress: ParticipantProgress, consentRequired: boolean }`
  - `progress` comes directly from `computeParticipantProgress(...)` in `src/domain/state-machine.ts`.

## 3. Participant Questionnaire & Intervention Steps (Server-Side Locked!)
All step endpoints below first call `assertParticipantConsented(...)`: if the participant's batch has `requireOnlineConsent === true` and no `ConsentRecord` exists for `participant.code`, they return `403 { error, details: { code: "CONSENT_REQUIRED" } }`.
- `POST /api/study/questionnaire/open` (requires participant auth)
  - Body: `{ type: "BASELINE" | "SESSION_PRE" | "SESSION_POST" | "POST_TEST" | "FOLLOW_UP", sessionNumber?: number }`
  - Calls `assertCanOpenOrSubmitStep(...)` — returns `403` if locked or already submitted (unvoided).
  - Reuses existing unvoided draft (`submittedAt === null`) or creates one with server `openedAt = new Date()`.
  - `200 { submissionId: string, type, sessionNumber: number | null, openedAt: string, openedAtShanghai: string }`
- `POST /api/study/questionnaire/submit` (requires participant auth)
  - Body: `{ type: "BASELINE" | "SESSION_PRE" | "SESSION_POST" | "POST_TEST" | "FOLLOW_UP", sessionNumber?: number, answers: Record<string, number> }`
  - Calls `assertCanOpenOrSubmitStep(...)` — `403` if locked or already completed.
  - Validates all items via `validateLongAnswers` / `validateShortAnswers` — `400 { error, details: { missingIds, fieldErrors } }` if incomplete or invalid VAS.
  - Computes scores via `scoreLongQuestionnaire` / `scoreShortQuestionnaire`, persists `submittedAt = new Date()`, `answersJson`, `scoresJson`.
  - `200 { submissionId: string, submittedAt: string, submittedAtShanghai: string, scores }`
- `POST /api/study/intervention/enter` (requires participant auth)
  - Body: `{ sessionNumber: number }`
  - Calls `assertCanOpenOrSubmitStep(...)` for `INTERVENTION` — `403` if locked or already completed.
  - Reuses existing unvoided incomplete `InterventionRecord` or creates one with server `enteredAt = new Date()`.
  - `200 { recordId: string, sessionNumber: number, group: "G1" | "G2" | "G3", enteredAt: string, enteredAtShanghai: string, externalClickedAt: string | null, externalUrl: string | null, group3MinWaitSeconds: number }`
- `POST /api/study/intervention/click-external` (requires participant auth)
  - Body: `{ sessionNumber: number }`
  - Records `externalClickedAt = new Date()` if not already set on active unvoided `InterventionRecord`.
  - `200 { ok: true, externalClickedAt: string }`
- `POST /api/study/intervention/complete` (requires participant auth)
  - Body: `{ sessionNumber: number }`
  - Calls `assertCanOpenOrSubmitStep(...)` (`403` if step locked, already completed, or participant is in Group 3).
  - For G1/G2, also verifies `externalClickedAt !== null` (returns `400` if not clicked yet).
  - Sets `completedAt = new Date()` on active unvoided `InterventionRecord`.
  - `200 { ok: true, completedAt: string, completedAtShanghai: string }`
- Note on Group 3 (`G3`): Group 3 follows a simplified pre/post/follow-up flow (`BASELINE` → batch-controlled `POST_TEST` → `FOLLOW_UP`) with no session steps. Any `SESSION_PRE`, `INTERVENTION`, or `SESSION_POST` request by a `G3` participant is rejected with `403`, and `POST_TEST` unlocks only when the participant's batch `group3PostTestOpenAt` is set and `now >= group3PostTestOpenAt`.

## 4. Admin Auth
- `POST /api/admin/auth/login` — Body `{ passcode: string }` → `200 { ok: true }` or `401`
- `POST /api/admin/auth/logout` → `200 { ok: true }`
- `GET /api/admin/auth/me` → `200 { authenticated: boolean }`

## 5. Admin Dashboard, Participants, Voiding, Config & Export (All require admin auth, else `401`)
- `GET /api/admin/overview`
  - Query params optional: `batchId`, `group`, `search`, `onlyAnomalies` (`"true"`)
  - Returns `{ config, batches, stats: { totalParticipants, activeSessionsCount, completedBaselineCount, completedPostTestCount, anomalyParticipantCount, totalAnomalySessions }, participants: AdminParticipantRow[] }`
  - Each `AdminParticipantRow` includes: `id, code, group, batchId, batchCode, batchName, isActive, notes, hasActiveSession, activeSessionLastSeenAt, activeSessionLastSeenShanghai, hasAnomaly, anomalyCount, progress, submissions (including voided), interventions (including voided), sessionTimings, recordCount, canDelete`.
  - `recordCount: number` counts all questionnaire submissions (including drafts) and intervention records, including voided records. `canDelete: boolean` is true when `recordCount` is zero and no standalone `ConsentRecord` exists for the participant code. Deletion rechecks eligibility on the server.
- `POST /api/admin/participants` (batch create)
  - Body: `{ batchId: string, items: Array<{ code: string, group: "G1" | "G2" | "G3", notes?: string }> }` (1–500 items)
  - `201 { createdCount: number, skippedCodes: string[], participants }`
- `PATCH /api/admin/participants/[id]`
  - Body: `{ isActive?: boolean, batchId?: string, group?: "G1" | "G2" | "G3", notes?: string, releaseSession?: boolean }`
  - `200 { participant }`
- `DELETE /api/admin/participants/[id]`
  - `200 { ok: true, deletedId: string, deletedCode: string }` when the participant has no questionnaire, intervention, or consent signing records.
  - `404` if the ID does not exist; `409 { error, details: { submissionCount: number, interventionCount: number, consentCount: number } }` if any record exists, including voided records or consent records.
- `POST /api/admin/participants/batch-delete`
  - Body: `{ ids: string[] }` (1–500 IDs; duplicates are ignored).
  - `200 { deletedCount: number, deletedIds: string[], deletedCodes: string[], blocked: Array<{ id: string, code: string, submissionCount: number, interventionCount: number, consentCount: number, reason: string }>, missingIds: string[] }`.
  - Deletes only participants with zero questionnaire, intervention, and consent signing records. Existing IDs with records are reported in `blocked`; unknown IDs are reported in `missingIds`.
- `POST /api/admin/participants/batch-status`
  - Body: `{ ids: string[], isActive: boolean }` (1–500 IDs; duplicates are ignored).
  - `200 { updatedCount: number }` counts matching participants; missing IDs are ignored. Deactivation clears both active-session fields; activation leaves them untouched.
- `POST /api/admin/void`
  - Body: `{ targetType: "QUESTIONNAIRE" | "INTERVENTION", recordId: string, reason: string }`
  - Marks record `isVoided = true, voidReason = reason, voidedAt = new Date()`. Never deletes.
  - `200 { ok: true }`
- `GET /api/admin/config` → `200 { config, batches }`
- `PATCH /api/admin/config`
  - Body: `{ group1Url?: string, group2Url?: string, anomalyThresholdMinutes?: number, anomalyMode?: "TRANSITION_GAPS" | "LITERAL_DOC", group3MinWaitSeconds?: number }`
  - `200 { config }`
- `POST /api/admin/batches` — Body `{ code: string, name: string, sessionOrder: number[], followUpOpenAt?: string | null, group3PostTestOpenAt?: string | null, isDefault?: boolean, requireOnlineConsent?: boolean, dailyUnlockEnabled?: boolean }` → `201 { batch }`
- `PATCH /api/admin/batches/[id]` — Body `{ name?: string, sessionOrder?: number[], followUpOpenAt?: string | null, group3PostTestOpenAt?: string | null, isDefault?: boolean, requireOnlineConsent?: boolean, dailyUnlockEnabled?: boolean }` → `200 { batch }`
- `GET /api/admin/export?format=summary-csv|details-csv|json|consent-csv|consent-json&batchId=...`
  - Returns file download with proper `Content-Type` (`text/csv; charset=utf-8` or `application/json; charset=utf-8`), `Content-Disposition: attachment; filename="..."`, and `Cache-Control: no-store`.
  - Research data exports (`summary-csv`, `details-csv`, `json`) are strictly separated from consent signing records per ethics committee requirements:
    - `summary-csv` includes `theraissistAccount` right after `isActive` and omits consent signing fields. For `G3` participants, `totalCoreSteps = 2`, all session columns are empty, and `hasAnyTimingAnomaly = false`.
    - `json` includes top-level `fieldNotes` (`rawAnswersVsScores`, `interventionDurationNull`, `theraissistAccount`, `consent`, `group3Flow`) before `configSnapshot`, each batch includes `group3PostTestOpenAtShanghai` / `group3PostTestOpenAtIso`, and each `participants[*]` item includes `theraissistAccount` (`string | null`) without merging consent signing records (`G3` has `totalCoreSteps = 2` and `sessionTimings = []`).
  - Independent consent signing exports (`consent-csv` → `study-consent-records.csv`, `consent-json` → `study-consent-records.json`) contain only `participantCode`, Shanghai + ISO `signedAt`, and `consentVersion` (optionally filtered by `batchId` codes without mixing questionnaire or intervention data).
