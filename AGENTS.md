# AGENTS.md — Study Platform (Research 2 Remote Assessment)

> Single AI rule entry for this repository. Anything enforced by `pnpm check` (`eslint`, `tsc`, `scripts/arch-guard.mjs`, `vitest`, `next build`) is checked automatically—run `pnpm check` before any commit or deploy.

## Project Identity & Authoritative Docs
- **Purpose**: Unified remote assessment, sequential server-side locking, timing audit, auto-scoring, and export platform for SZU Psychology Study 2 (3 groups: G1 TherAIssist, G2 倾心 `https://qing.echoxai.net/login`, G3 20-min waitlist).
- **Authoritative references**:
  - Original verbatim requirements: `docs/REQUIREMENTS_V1.md`
  - Engineering spec & agreed decisions: `SPEC.md`
  - REST API contract: `API_CONTRACT.md`

## Single Verification Gate & Deployment
- **Quality gate**: Run `pnpm check` (`eslint --max-warnings 0` + `tsc --noEmit` + `node scripts/arch-guard.mjs` + `vitest run` + `next build`). Enforced locally by `.githooks/pre-push` (auto-configured via `pnpm prepare`) and in `.github/workflows/ci.yml`.
- **One-command ECS deploy**: Run `pnpm deploy:ecs` (`scripts/deploy-ecs.sh`) to build locally (NEVER build on ECS—1.6 GiB RAM), sync `.next/standalone` to `talent-ecs:/opt/study-platform`, auto-push Prisma schema changes, restart `study-platform.service` (port `3210`, `MemoryMax=280M`), and verify `https://study.echoxai.net/api/health`.

## Layer Architecture (Enforced by `scripts/arch-guard.mjs`)
- `src/domain/`: Pure domain logic only (zero `next`, `react`, `prisma`, or `src/server` imports).
  - **Academic integrity**: `src/domain/scales.ts` contains verbatim questionnaire texts & instructions locked by SHA-256 in `scripts/arch-guard.mjs`. Never alter wording/punctuation unless explicitly instructed by the research team and updating both the hash and tests.
- `src/server/`: Prisma singleton (`db.ts`), no-store HTTP helpers (`http.ts`), single-active-session participant auth + isolated admin auth (`auth.ts`), and transactional study service (`study-service.ts`).
- `src/app/api/`: Zod-validated REST endpoints; all step transitions MUST call `assertCanOpenOrSubmitStep` server-side.
- `src/components/{study,admin}/` & `src/app/`: BoardUI views only—semantic tokens (no raw Tailwind palette or hex/oklch literals), composite typography utilities (`src/styles/typography.css`), `cx()` from `@/utils/cx`, icons from `@remixicon/react`, max 800 lines per business file.

## Operational Guardrails
- After editing `prisma/schema.prisma`, always run `pnpm db:generate` (and `pnpm db:push` locally).
- Never physically delete questionnaire submissions or intervention records; voiding sets `isVoided = true` with `voidReason` and `voidedAt` and retains records in all exports.
- Never commit `.env` or production database dumps.
