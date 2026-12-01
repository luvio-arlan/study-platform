"use client";

import {
  RiAlertFill,
  RiEyeLine,
  RiLogoutCircleRLine,
} from "@remixicon/react";
import { Chip } from "@/components/base/badges/chip";
import { StatusDot } from "@/components/base/badges/status-dot";
import { Button } from "@/components/base/buttons/button";
import {
  normalizeSessionTiming,
  type AdminParticipantRow,
  type AdminPlatformConfig,
  type AdminStepStatus,
} from "@/components/admin/types";
import {
  GROUP_CHIP_COLORS,
  GROUP_SHORT_NAMES,
  OVERALL_STATUS_META,
} from "@/components/study/types";
import { cx } from "@/utils/cx";

function StepMiniPill({
  label,
  status,
}: {
  label: string;
  status: AdminStepStatus;
}) {
  return (
    <span
      className={cx(
        "inline-flex items-center rounded-md px-1.5 py-0.5 text-caption-2-medium whitespace-nowrap tabular-nums",
        status === "COMPLETED"
          ? "bg-status-lime-background text-status-lime-text"
          : status === "AVAILABLE"
            ? "bg-status-blue-background text-status-blue-text"
            : "bg-background-tertiary-default text-text-tertiary",
      )}
    >
      {label}
    </span>
  );
}

function AnomalyBadges({
  row,
  anomalyMode,
}: {
  row: AdminParticipantRow;
  anomalyMode: AdminPlatformConfig["anomalyMode"];
}) {
  const anomalous = row.sessionTimings
    .map(normalizeSessionTiming)
    .filter((t) => t.isAnomaly);

  if (anomalous.length === 0) {
    return (
      <span className="text-caption-1-regular text-text-tertiary">正常</span>
    );
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {anomalous.map((t) => {
        const parts: string[] = [];
        if (t.isPreToInterventionAnomaly) {
          const val =
            anomalyMode === "LITERAL_DOC"
              ? t.preSubmitToInterventionCompleteSec
              : t.preSubmitToInterventionEnterSec;
          parts.push(`前→干 ${val ?? "?"}s`);
        }
        if (t.isInterventionToPostAnomaly) {
          parts.push(`干→后 ${t.interventionCompleteToPostOpenSec ?? "?"}s`);
        }
        return (
          <Chip
            key={t.sessionNumber}
            variant="caption"
            color="rose"
            className="gap-1 tabular-nums"
          >
            <RiAlertFill className="size-3 shrink-0" aria-hidden />
            S{t.sessionNumber}（{parts.join(" / ")}）
          </Chip>
        );
      })}
    </div>
  );
}

export interface AdminOverviewTableProps {
  participants: AdminParticipantRow[];
  anomalyMode: AdminPlatformConfig["anomalyMode"];
  scopeLabel: string;
  refreshing: boolean;
  onReleaseSession: (participantId: string, code: string) => Promise<void>;
  onViewDetail: (participantId: string) => void;
}

export function AdminOverviewTable({
  participants,
  anomalyMode,
  scopeLabel,
  refreshing,
  onReleaseSession,
  onViewDetail,
}: AdminOverviewTableProps) {
  return (
    <section className="rounded-3xl border border-separator-border bg-background-primary-default p-6 shadow-xs">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <h2 className="text-title-3-semibold text-text-primary">
            进度与时序核查
          </h2>
          <Chip variant="caption" color="soft" className="tabular-nums">
            {participants.length} 人
          </Chip>
        </div>
        <span className="text-caption-1-regular text-text-secondary">
          当前导出范围：{scopeLabel}
        </span>
      </div>

      <div
        className={cx(
          "overflow-x-auto rounded-2xl border border-separator-border transition-opacity",
          refreshing && "opacity-75",
        )}
      >
        <table className="bui-table">
          <thead>
            <tr>
              <th>被试编号</th>
              <th>组别 / 批次</th>
              <th>整体状态</th>
              <th>分步完成情况</th>
              <th>时序核查</th>
              <th>活跃会话</th>
              <th className="text-end">操作</th>
            </tr>
          </thead>
          <tbody>
            {participants.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="py-12 text-center text-body-regular text-text-secondary"
                >
                  暂无符合条件的被试记录。
                </td>
              </tr>
            ) : (
              participants.map((row) => {
                const statusMeta =
                  OVERALL_STATUS_META[row.progress.overallStatus];
                return (
                  <tr
                    key={row.id}
                    className={cx(
                      row.hasAnomaly && "bg-background-tertiary-error/25",
                    )}
                  >
                    <td>
                      <div className="space-y-1">
                        <p className="text-body-semibold text-text-primary tabular-nums">
                          {row.code}
                        </p>
                        {!row.isActive ? (
                          <Chip variant="caption" color="rose">
                            已停用
                          </Chip>
                        ) : null}
                      </div>
                    </td>
                    <td>
                      <div className="flex flex-col items-start gap-1">
                        <Chip
                          variant="caption"
                          color={GROUP_CHIP_COLORS[row.group]}
                        >
                          {GROUP_SHORT_NAMES[row.group]}
                        </Chip>
                        <span className="text-caption-1-regular text-text-secondary">
                          {row.batchName}
                        </span>
                      </div>
                    </td>
                    <td>
                      <div className="flex flex-col items-start gap-1">
                        <Chip variant="caption" color={statusMeta.color}>
                          {statusMeta.label}
                        </Chip>
                        <span className="text-caption-1-regular text-text-secondary tabular-nums">
                          {row.progress.completedCoreSteps} /{" "}
                          {row.progress.totalCoreSteps} 步
                        </span>
                      </div>
                    </td>
                    <td>
                      <div className="flex max-w-md flex-wrap gap-1">
                        <StepMiniPill
                          label="基线"
                          status={row.progress.baseline.status}
                        />
                        {row.progress.sessions.map((s) => (
                          <span
                            key={s.sessionNumber}
                            className="inline-flex items-center gap-0.5 rounded-lg border border-separator-border bg-background-secondary-default/55 px-1 py-0.5"
                          >
                            <span className="px-0.5 text-caption-2-semibold text-text-secondary tabular-nums">
                              S{s.sessionNumber}
                            </span>
                            <StepMiniPill label="前" status={s.pre.status} />
                            <StepMiniPill
                              label="干"
                              status={s.intervention.status}
                            />
                            <StepMiniPill label="后" status={s.post.status} />
                          </span>
                        ))}
                        <StepMiniPill
                          label="后测"
                          status={row.progress.postTest.status}
                        />
                        <StepMiniPill
                          label="随访"
                          status={row.progress.followUp.status}
                        />
                      </div>
                    </td>
                    <td>
                      <AnomalyBadges row={row} anomalyMode={anomalyMode} />
                    </td>
                    <td>
                      {row.hasActiveSession ? (
                        <div className="flex flex-col items-start gap-1.5">
                          <span className="inline-flex items-center gap-1.5 text-caption-1-medium text-text-primary">
                            <StatusDot color="green" />
                            在线
                          </span>
                          <Button
                            variant="secondary"
                            size="xs"
                            leadingIcon={RiLogoutCircleRLine}
                            onClick={() =>
                              void onReleaseSession(row.id, row.code)
                            }
                          >
                            释放会话
                          </Button>
                        </div>
                      ) : (
                        <span className="text-caption-1-regular text-text-tertiary">
                          离线
                        </span>
                      )}
                    </td>
                    <td className="text-end">
                      <Button
                        variant="secondary"
                        size="small"
                        leadingIcon={RiEyeLine}
                        onClick={() => onViewDetail(row.id)}
                      >
                        详情
                      </Button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
