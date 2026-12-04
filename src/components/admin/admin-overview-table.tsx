"use client";

import { useMemo, useState } from "react";
import {
  RiAlertFill,
  RiEyeLine,
  RiLogoutCircleRLine,
} from "@remixicon/react";
import { Focusable } from "react-aria-components";
import { Chip } from "@/components/base/badges/chip";
import { StatusDot } from "@/components/base/badges/status-dot";
import { Button } from "@/components/base/buttons/button";
import { IconButton } from "@/components/base/buttons/icon-button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { Pagination } from "@/components/base/pagination/pagination";
import { SearchField } from "@/components/base/search-field/search-field";
import { Select, SelectItem } from "@/components/base/select/select";
import { Tooltip, TooltipTrigger } from "@/components/base/tooltip/tooltip";
import {
  OVERALL_STATUS_DOT_COLOR,
  normalizeSessionTiming,
  type AdminBatchRecord,
  type AdminParticipantRow,
  type AdminPlatformConfig,
  type AdminStepStatus,
} from "@/components/admin/types";
import { GroupBadge } from "@/components/study/group-badge";
import { OVERALL_STATUS_META } from "@/components/study/types";
import { cx } from "@/utils/cx";

const PAGE_SIZE = 20;

const STEP_STATUS_LABEL: Record<AdminStepStatus, string> = {
  COMPLETED: "已完成",
  AVAILABLE: "进行中",
  LOCKED: "未开放",
};

function stepDotClass(status: AdminStepStatus): string {
  if (status === "COMPLETED") return "bg-status-dot-green";
  if (status === "AVAILABLE") return "bg-accent-text";
  return "bg-background-tertiary-hover";
}

function StepCapsule({
  label,
  status,
}: {
  label: string;
  status: AdminStepStatus;
}) {
  return (
    <span
      title={`${label}：${STEP_STATUS_LABEL[status]}`}
      className={cx(
        "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-caption-2-medium whitespace-nowrap",
        status === "COMPLETED"
          ? "border-separator-border bg-background-primary-default text-text-primary"
          : status === "AVAILABLE"
            ? "border-accent-border-strong bg-accent-surface text-text-primary"
            : "border-separator-border/70 bg-background-secondary-default/60 text-text-tertiary",
      )}
    >
      <span
        aria-hidden
        className={cx("size-1.5 shrink-0 rounded-full", stepDotClass(status))}
      />
      <span>{label}</span>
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
  if (row.group === "G3") {
    return (
      <span className="text-caption-1-regular text-text-tertiary">
        —（无节次）
      </span>
    );
  }

  const anomalous = row.sessionTimings
    .map(normalizeSessionTiming)
    .filter((t) => t.isAnomaly);

  if (anomalous.length === 0) {
    return (
      <span className="text-caption-1-regular text-text-tertiary">正常</span>
    );
  }

  return (
    <div className="flex flex-wrap gap-1">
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
  totalCount: number;
  batches: AdminBatchRecord[];
  selectedBatchId: string;
  onBatchChange: (batchId: string) => void;
  selectedGroup: string;
  onGroupChange: (group: string) => void;
  searchQuery: string;
  onSearchChange: (search: string) => void;
  onlyAnomalies: boolean;
  onOnlyAnomaliesChange: (value: boolean) => void;
  onResetFilters: () => void;
  anomalyMode: AdminPlatformConfig["anomalyMode"];
  scopeLabel: string;
  refreshing: boolean;
  onReleaseSession: (participantId: string, code: string) => Promise<void>;
  onViewDetail: (participantId: string) => void;
}

export function AdminOverviewTable({
  participants,
  totalCount,
  batches,
  selectedBatchId,
  onBatchChange,
  selectedGroup,
  onGroupChange,
  searchQuery,
  onSearchChange,
  onlyAnomalies,
  onOnlyAnomaliesChange,
  onResetFilters,
  anomalyMode,
  scopeLabel,
  refreshing,
  onReleaseSession,
  onViewDetail,
}: AdminOverviewTableProps) {
  const [pageState, setPageState] = useState<{
    filterKey: string;
    page: number;
  }>({ filterKey: "", page: 1 });

  const filterKey = `${selectedBatchId}|${selectedGroup}|${searchQuery}|${onlyAnomalies}`;
  const isFiltered =
    selectedBatchId !== "ALL" ||
    selectedGroup !== "ALL" ||
    searchQuery.trim() !== "" ||
    onlyAnomalies;

  const totalPages = Math.max(1, Math.ceil(participants.length / PAGE_SIZE));
  const rawPage = pageState.filterKey === filterKey ? pageState.page : 1;
  const currentPage = Math.min(rawPage, totalPages);

  const pageRows = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return participants.slice(start, start + PAGE_SIZE);
  }, [participants, currentPage]);

  const startIndex = participants.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const endIndex = Math.min(currentPage * PAGE_SIZE, participants.length);

  return (
    <section className="overflow-hidden rounded-2xl border border-separator-border bg-background-primary-default shadow-2xs">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-separator-border px-5 py-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-title-3-semibold text-text-primary">
            进度与时序核查
          </h2>
          <span className="text-caption-1-medium text-text-secondary tabular-nums">
            显示 {participants.length} / {totalCount} 人
          </span>
          {isFiltered ? (
            <Button variant="ghost" size="xs" onClick={onResetFilters}>
              重置筛选
            </Button>
          ) : null}
        </div>
        <span className="text-caption-1-regular text-text-secondary">
          当前导出范围：{scopeLabel}
        </span>
      </div>

      {/* Integrated Toolbar — all controls h-9 */}
      <div className="flex flex-wrap items-center gap-2.5 border-b border-separator-border bg-background-secondary-default/45 px-5 py-3">
        <SearchField
          aria-label="搜索编号或备注"
          size="small"
          shape="rounded"
          placeholder="搜索编号或备注…"
          clearLabel="清空搜索"
          value={searchQuery}
          onChange={onSearchChange}
          className="min-w-[220px] flex-1"
        />

        <Select
          aria-label="筛选批次"
          size="sm"
          selectedKey={selectedBatchId}
          onSelectionChange={(key) => onBatchChange(String(key))}
          className="w-full sm:w-48"
        >
          <SelectItem id="ALL" textValue="全部批次">
            全部批次
          </SelectItem>
          {batches.map((b) => (
            <SelectItem key={b.id} id={b.id} textValue={b.name}>
              {b.name}（{b.code}）
            </SelectItem>
          ))}
        </Select>

        <Select
          aria-label="筛选组别"
          size="sm"
          selectedKey={selectedGroup}
          onSelectionChange={(key) => onGroupChange(String(key))}
          className="w-full sm:w-44"
        >
          <SelectItem id="ALL" textValue="全部组别">
            全部组别
          </SelectItem>
          <SelectItem id="G1" textValue="组 1 · TherAIssist">
            组 1 · TherAIssist
          </SelectItem>
          <SelectItem id="G2" textValue="组 2 · 倾心平台">
            组 2 · 倾心平台
          </SelectItem>
          <SelectItem id="G3" textValue="组 3 · 前后测对照">
            组 3 · 前后测对照
          </SelectItem>
        </Select>

        <div className="inline-flex h-9 items-center rounded-2lg border border-border-button-default bg-background-primary-default px-3 shadow-2xs">
          <Checkbox
            size="sm"
            isSelected={onlyAnomalies}
            onChange={onOnlyAnomaliesChange}
          >
            仅看时序异常
          </Checkbox>
        </div>
      </div>

      {/* Table */}
      <div
        className={cx(
          "overflow-x-auto transition-opacity",
          refreshing && "opacity-75",
        )}
      >
        <table className="bui-table">
          <thead>
            <tr>
              <th>被试编号</th>
              <th>组别 / 批次</th>
              <th>整体状态</th>
              <th>阶段进度</th>
              <th>时序核查</th>
              <th>会话</th>
              <th className="text-end">操作</th>
            </tr>
          </thead>
          <tbody>
            {pageRows.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="py-12 text-center text-body-regular text-text-secondary"
                >
                  暂无符合条件的被试记录。
                </td>
              </tr>
            ) : (
              pageRows.map((row) => {
                const statusMeta =
                  OVERALL_STATUS_META[row.progress.overallStatus];
                const statusDotColor =
                  OVERALL_STATUS_DOT_COLOR[row.progress.overallStatus];

                return (
                  <tr
                    key={row.id}
                    onClick={() => onViewDetail(row.id)}
                    className={cx(
                      "cursor-pointer transition-colors hover:bg-background-secondary-default/45",
                      row.hasAnomaly && "bg-background-tertiary-error/25",
                    )}
                  >
                    <td>
                      <div className="flex flex-col items-start gap-1">
                        <span className="text-body-medium font-semibold text-text-primary tabular-nums">
                          {row.code}
                        </span>
                        {!row.isActive ? (
                          <Chip variant="caption" color="rose">
                            已停用
                          </Chip>
                        ) : null}
                      </div>
                    </td>

                    <td>
                      <div className="flex flex-col items-start gap-1">
                        <GroupBadge group={row.group} size="sm" />
                        <span className="text-caption-1-regular text-text-secondary">
                          {row.batchName}
                        </span>
                      </div>
                    </td>

                    <td>
                      <div className="flex flex-col items-start gap-1">
                        <span className="inline-flex items-center gap-1.5 text-body-2-medium text-text-primary whitespace-nowrap">
                          <StatusDot color={statusDotColor} />
                          {statusMeta.label}
                        </span>
                        <span className="text-caption-1-regular text-text-secondary tabular-nums">
                          {row.group === "G3"
                            ? `${row.progress.completedTotalSteps} / ${row.progress.totalSteps} 份问卷`
                            : `${row.progress.completedCoreSteps} / ${row.progress.totalCoreSteps} 步`}
                        </span>
                      </div>
                    </td>

                    <td>
                      <div className="flex max-w-md flex-wrap items-center gap-1">
                        <StepCapsule
                          label="基线"
                          status={row.progress.baseline.status}
                        />
                        {row.progress.sessions.map((s) => (
                          <span
                            key={s.sessionNumber}
                            title={`第 ${s.sessionNumber} 节（${s.theme}）：前测 ${STEP_STATUS_LABEL[s.pre.status]} · 干预 ${STEP_STATUS_LABEL[s.intervention.status]} · 后测 ${STEP_STATUS_LABEL[s.post.status]}`}
                            className="inline-flex items-center gap-1 rounded-md border border-separator-border bg-background-secondary-default/55 px-1.5 py-0.5 text-caption-2-medium text-text-secondary tabular-nums"
                          >
                            <span>S{s.sessionNumber}</span>
                            <span className="inline-flex items-center gap-0.5">
                              <span
                                aria-hidden
                                className={cx(
                                  "size-1.5 rounded-full",
                                  stepDotClass(s.pre.status),
                                )}
                              />
                              <span
                                aria-hidden
                                className={cx(
                                  "size-1.5 rounded-full",
                                  stepDotClass(s.intervention.status),
                                )}
                              />
                              <span
                                aria-hidden
                                className={cx(
                                  "size-1.5 rounded-full",
                                  stepDotClass(s.post.status),
                                )}
                              />
                            </span>
                          </span>
                        ))}
                        <StepCapsule
                          label="后测"
                          status={row.progress.postTest.status}
                        />
                        <StepCapsule
                          label="随访"
                          status={row.progress.followUp.status}
                        />
                        {row.group === "G3" ? (
                          <span className="text-caption-2-medium text-text-tertiary">
                            仅前后测
                          </span>
                        ) : null}
                      </div>
                    </td>

                    <td>
                      <AnomalyBadges row={row} anomalyMode={anomalyMode} />
                    </td>

                    <td>
                      {row.hasActiveSession ? (
                        <span className="inline-flex items-center gap-1.5 text-caption-1-medium text-text-primary whitespace-nowrap">
                          <StatusDot color="green" />
                          在线
                        </span>
                      ) : (
                        <span className="text-caption-1-regular text-text-tertiary">
                          离线
                        </span>
                      )}
                    </td>

                    <td
                      className="text-end"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {row.hasActiveSession ? (
                          <TooltipTrigger>
                            <Focusable>
                              <IconButton
                                variant="ghost"
                                size="small"
                                icon={RiLogoutCircleRLine}
                                aria-label={`释放 ${row.code} 的活跃会话`}
                                onClick={() =>
                                  void onReleaseSession(row.id, row.code)
                                }
                              />
                            </Focusable>
                            <Tooltip>释放活跃会话</Tooltip>
                          </TooltipTrigger>
                        ) : null}

                        <Button
                          variant="secondary"
                          size="small"
                          leadingIcon={RiEyeLine}
                          onClick={() => onViewDetail(row.id)}
                        >
                          详情
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      {participants.length > PAGE_SIZE ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-separator-border px-5 py-3">
          <span className="text-caption-1-regular text-text-secondary tabular-nums">
            第 {startIndex}–{endIndex} 条，共 {participants.length} 条
          </span>
          <div className="w-full sm:w-auto sm:min-w-[340px]">
            <Pagination
              page={currentPage}
              totalPages={totalPages}
              onChange={(nextPage) =>
                setPageState({ filterKey, page: nextPage })
              }
              previousLabel="上一页"
              nextLabel="下一页"
              aria-label="总览分页导航"
            />
          </div>
        </div>
      ) : null}
    </section>
  );
}
