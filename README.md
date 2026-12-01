# 研究二远程施测平台 (`study-platform`)

深圳大学心理系硕士研究课题（《Z 世代员工的自我概念清晰度对员工投入的影响机制及干预研究》研究二）三组远程施测、服务端顺序锁、精确时序审计与自动计分导出平台。

- **线上地址**：https://study.echoxai.net
- **管理端入口**：https://study.echoxai.net/admin/login
- **原始定版需求**：[docs/REQUIREMENTS_V1.md](./docs/REQUIREMENTS_V1.md)
- **工程决策规范**：[SPEC.md](./SPEC.md)
- **接口契约**：[API_CONTRACT.md](./API_CONTRACT.md)

## 核心架构

| 目录 | 职责 | 硬约束 |
| :--- | :--- | :--- |
| `src/domain/` | 5 套逐字量表、自动计分、线性状态机与顺序锁、三段时序异常计算、CSV/JSON 导出 | 零框架/DB 依赖、`scales.ts` SHA-256 防篡改锁、100% 单测覆盖 |
| `src/server/` | Prisma 单例、no-store 响应工具、单活互斥并发锁 + 管理端隔离认证、事务编排 | `Cache-Control: no-store`、禁止模块级数据缓存 |
| `src/app/api/` | 21 个 Zod 校验 REST 接口 | 每步 `open`/`submit`/`enter`/`complete` 强服务端校验锁 |
| `src/components/{study,admin}/` | BoardUI 被试端与管理端界面 | 仅语义 Token、复合字体类、`cx()`、单文件 ≤800 行 |
| `scripts/` | 架构守卫 (`arch-guard.mjs`)、一键 ECS 部署 (`deploy-ecs.sh`)、每日备份 (`backup-db.sh`) | 接入 `pnpm check`、`.githooks/pre-push` 与 GitHub Actions CI |

## 本地开发

```bash
pnpm install
pnpm db:up          # 启动本地 PostgreSQL (端口 5439)
pnpm db:generate
pnpm db:push
pnpm db:seed        # 初始化 PILOT/FORMAL 批次与 G1-P01 / G2-P01 / G3-P01
pnpm dev            # http://localhost:3010
```

- 本地 `.env` 默认管理端口令见 `.env.example`（`ADMIN_PASSCODE`）。

## 唯一质量门禁

```bash
pnpm check
# 依次执行：eslint --max-warnings 0 -> tsc --noEmit -> node scripts/arch-guard.mjs -> vitest run -> next build
```

本地 `git push` 自动由 `.githooks/pre-push` 触发门禁，GitHub Actions 由 `.github/workflows/ci.yml` 执行同一套门禁。

## 阿里云 ECS 部署与运维

- **一键部署**（本地构建 standalone → `rsync` 到 `talent-ecs:/opt/study-platform` → 按需 `prisma db push` → 重启 `study-platform.service` → 验收公网 `/api/health`）：
  ```bash
  pnpm deploy:ecs
  ```
- **禁止在 ECS 本地构建**（ECS 内存 1.6 GiB，构建易 OOM）。
- **服务资源限制**：`study-platform.service` 监听 `127.0.0.1:3210`，已配置 `--max-old-space-size=192` 与 `MemoryMax=280M`，常驻约 75–120 MiB。
- **每日自动备份**：`/etc/cron.d/study-platform-backup` 每日 03:00 执行 `scripts/backup-db.sh`，gzip 压缩保存至 `/opt/study-platform/backups/`（保留 30 天）。
- **修改线上管理口令**：编辑 ECS `/opt/study-platform/.env` 中的 `ADMIN_PASSCODE` 后执行 `systemctl restart study-platform`。
