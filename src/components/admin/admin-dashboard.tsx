"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  RiAlertFill,
  RiCheckDoubleLine,
  RiCheckboxCircleFill,
  RiDashboardLine,
  RiDownload2Line,
  RiErrorWarningFill,
  RiEyeLine,
  RiFileCodeLine,
  RiFileExcel2Line,
  RiGroupLine,
  RiLogoutBoxRLine,
  RiLogoutCircleRLine,
  RiPulseLine,
  RiRefreshLine,
  RiSearchLine,
  RiSettings3Line,
  RiShieldUserLine,
  RiUserSettingsLine,
} from "@remixicon/react";
import { Chip } from "@/components/base/badges/chip";
import { StatusDot } from "@/components/base/badges/status-dot";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { Input } from "@/components/base/input/input";
import { Select, SelectItem } from "@/components/base/select/select";
import { Skeleton, SkeletonText } from "@/components/base/skeleton/skeleton";
import { Tab, TabList, TabPanel, Tabs } from "@/components/base/tabs/tabs";
import { toast } from "@/components/base/toast/toast";
import { PageTransition } from "@/components/foundations/motion/page-transition";
import { ConfigBatchesTab } from "@/components/admin/config-batches-tab";
import { ParticipantDetailModal } from "@/components/admin/participant-detail-modal";
import { ParticipantsManagerTab } from "@/components/admin/participants-manager-tab";
import {
  normalizeSessionTiming,
  type AdminOverviewResponse,
  type AdminParticipantRow,
} from "@/components/admin/types";
import {
  GROUP_CHIP_COLORS,
  GROUP_SHORT_NAMES,
  OVERALL_STATUS_META,
} from "@/components/study/types";
import type { StepState } from "@/domain/state-machine";
import { cx } from "@/utils/cx";

function StepMiniPill({
  label,
  status,
}: {
  label: string;
  status: StepState["status"];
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

function KpiCard({
  label,
  value,
  sublabel,
  icon: Icon,
  highlightError = false,
}: {
  label: string;
  value: number;
  sublabel?: string;
  icon: typeof RiGroupLine;
  highlightError?: boolean;
}) {
  return (
    <div
      className={cx(
        "rounded-3xl border p-5 shadow-xs",
        highlightError && value > 0
          ? "border-border-error-default bg-background-tertiary-error/45"
          : "border-separator-border bg-background-primary-default",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-caption-1-medium text-text-secondary">{label}</p>
        <span
          className={cx(
            "flex size-8 items-center justify-center rounded-xl",
            highlightError && value > 0
              ? "bg-notification-error-background text-notification-error-foreground"
              : "bg-background-secondary-default text-text-secondary",
          )}
        >
          <Icon className="size-4" aria-hidden />
        </span>
      </div>
      <p
        className={cx(
          "mt-3 text-display-4-semibold tabular-nums",
          highlightError && value > 0
            ? "text-text-error-primary"
            : "text-text-primary",
        )}
      >
        {value}
      </p>
      {sublabel ? (
        <p className="mt-1 text-caption-1-regular text-text-tertiary">
          {sublabel}
        </p>
      ) : null}
    </div>
  );
}

export function AdminDashboard() {
  const router = useRouter();
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<string>("overview");

  // Filters
  const [selectedBatchId, setSelectedBatchId] = useState<string>("ALL");
  const [selectedGroup, setSelectedGroup] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [onlyAnomalies, setOnlyAnomalies] = useState<boolean>(false);

  // Detail modal
  const [detailParticipantId, setDetailParticipantId] = useState<string | null>(
    null,
  );
  const [loggingOut, setLoggingOut] = useState(false);

  const fetchOverview = useCallback(
    async (silent = false) => {
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const params = new URLSearchParams();
        if (selectedBatchId !== "ALL") params.set("batchId", selectedBatchId);
        if (selectedGroup !== "ALL") params.set("group", selectedGroup);
        if (searchQuery.trim()) params.set("search", searchQuery.trim());
        if (onlyAnomalies) params.set("onlyAnomalies", "true");

        const queryStr = params.toString();
        const url = queryStr
          ? `/api/admin/overview?${queryStr}`
          : "/api/admin/overview";

        const res = await fetch(url, {
          method: "GET",
          cache: "no-store",
        });

        if (res.status === 401) {
          router.replace("/admin/login");
          return;
        }

        const payload = (await res.json().catch(() => ({}))) as
          | AdminOverviewResponse
          | { error?: string };

        if (!res.ok) {
          setError(
            ("error" in payload && payload.error) || "无法加载管理端总览数据。",
          );
          setLoading(false);
          setRefreshing(false);
          return;
        }

        setData(payload as AdminOverviewResponse);
        setLoading(false);
        setRefreshing(false);
      } catch {
        setError("网络连接异常，无法获取管理端数据。");
        setLoading(false);
        setRefreshing(false);
      }
    },
    [router, selectedBatchId, selectedGroup, searchQuery, onlyAnomalies],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchOverview(data !== null);
    }, 150);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedBatchId, selectedGroup, searchQuery, onlyAnomalies]);

  const handleReleaseSession = async (participantId: string, code: string) => {
    try {
      const res = await fetch(`/api/admin/participants/${participantId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ releaseSession: true }),
      });
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast.error("释放会话失败", {
          description: payload.error || "请稍后重试。",
        });
        return;
      }
      toast.success(`已释放 ${code} 的活跃会话`, {
        description: "该被试现在可在新设备上重新登录。",
      });
      await fetchOverview(true);
    } catch {
      toast.error("网络异常，释放失败");
    }
  };

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await fetch("/api/admin/auth/logout", {
        method: "POST",
        cache: "no-store",
      });
      router.push("/admin/login");
      router.refresh();
    } catch {
      toast.error("退出登录失败");
      setLoggingOut(false);
    }
  };

  const detailParticipant: AdminParticipantRow | null = useMemo(() => {
    if (!detailParticipantId || !data) return null;
    return (
      data.participants.find((p) => p.id === detailParticipantId) ?? null
    );
  }, [detailParticipantId, data]);

  const buildExportUrl = (format: "summary-csv" | "details-csv" | "json") => {
    const params = new URLSearchParams({ format });
    if (selectedBatchId !== "ALL") {
      params.set("batchId", selectedBatchId);
    }
    return `/api/admin/export?${params.toString()}`;
  };

  const renderAnomalyBadges = (row: AdminParticipantRow) => {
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
              data?.config.anomalyMode === "LITERAL_DOC"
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
              S{t.sessionNumber} 时序异常（{parts.join(" / ")}）
            </Chip>
          );
        })}
      </div>
    );
  };

  if (loading && !data) {
    return (
      <div className="min-h-screen bg-background-full px-4 py-10 sm:px-8">
        <div className="mx-auto max-w-7xl space-y-6">
          <Skeleton className="h-14 w-full rounded-2xl" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-28 w-full rounded-3xl" />
            ))}
          </div>
          <div className="rounded-3xl border border-separator-border bg-background-primary-default p-6">
            <SkeletonText lines={5} />
          </div>
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background-full p-6">
        <div className="max-w-md rounded-3xl border border-border-error-default bg-background-primary-default p-8 text-center">
          <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-notification-error-background text-notification-error-foreground">
            <RiErrorWarningFill className="size-6" aria-hidden />
          </span>
          <h1 className="text-title-2-semibold text-text-primary">
            管理端加载失败
          </h1>
          <p className="mt-2 text-body-regular text-text-secondary">{error}</p>
          <div className="mt-6 flex justify-center gap-3">
            <Button
              variant="primary"
              leadingIcon={RiRefreshLine}
              onClick={() => void fetchOverview(false)}
            >
              重新加载
            </Button>
            <Button
              variant="secondary"
              onClick={() => router.push("/admin/login")}
            >
              返回登录
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const stats = data!.stats;
  const batches = data!.batches;
  const participants = data!.participants;

  return (
    <div className="min-h-screen bg-background-full text-text-primary">
      {/* Topbar */}
      <header className="sticky top-0 z-30 border-b border-separator-border bg-background-primary-default/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-2xl border border-border-button-default bg-background-secondary-default text-text-primary">
              <RiShieldUserLine className="size-5" aria-hidden />
            </span>
            <div>
              <h1 className="text-headline-semibold text-text-primary">
                主试管理控制台
              </h1>
              <p className="text-caption-1-regular text-text-secondary">
                研究二远程施测平台 · 深圳大学心理系
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ButtonLink
              href={buildExportUrl("summary-csv")}
              variant="secondary"
              size="small"
              leadingIcon={RiFileExcel2Line}
              download
            >
              汇总 CSV
            </ButtonLink>
            <ButtonLink
              href={buildExportUrl("details-csv")}
              variant="secondary"
              size="small"
              leadingIcon={RiDownload2Line}
              download
            >
              明细 CSV
            </ButtonLink>
            <ButtonLink
              href={buildExportUrl("json")}
              variant="secondary"
              size="small"
              leadingIcon={RiFileCodeLine}
              download
            >
              完整 JSON
            </ButtonLink>
            <Button
              variant="secondary"
              size="small"
              leadingIcon={RiRefreshLine}
              disabled={refreshing}
              onClick={() => void fetchOverview(true)}
            >
              {refreshing ? "刷新中…" : "刷新"}
            </Button>
            <Button
              variant="secondary"
              size="small"
              leadingIcon={RiLogoutBoxRLine}
              disabled={loggingOut}
              onClick={() => void handleLogout()}
            >
              退出
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-7 sm:px-6">
        <PageTransition variant="fade">
          <Tabs
            selectedKey={activeTab}
            onSelectionChange={(key) => setActiveTab(String(key))}
          >
            <TabList aria-label="管理端功能导航">
              <Tab
                id="overview"
                icon={RiDashboardLine}
                count={stats.totalParticipants}
              >
                进度与异常总览
              </Tab>
              <Tab id="participants" icon={RiUserSettingsLine}>
                编号管理
              </Tab>
              <Tab
                id="config"
                icon={RiSettings3Line}
                count={batches.length}
              >
                平台与批次配置
              </Tab>
            </TabList>

            {/* Tab 1: Overview & Anomalies */}
            <TabPanel id="overview" className="space-y-6 pt-2">
              {/* KPI Grid */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <KpiCard
                  label="总被试数"
                  value={stats.totalParticipants}
                  sublabel="当前筛选范围"
                  icon={RiGroupLine}
                />
                <KpiCard
                  label="活跃会话"
                  value={stats.activeSessionsCount}
                  sublabel="30 分钟内在线"
                  icon={RiPulseLine}
                />
                <KpiCard
                  label="已完成基线"
                  value={stats.completedBaselineCount}
                  sublabel="有效基线提交"
                  icon={RiCheckboxCircleFill}
                />
                <KpiCard
                  label="已完成后测"
                  value={stats.completedPostTestCount}
                  sublabel="主流程闭环"
                  icon={RiCheckDoubleLine}
                />
                <KpiCard
                  label="时序异常人数"
                  value={stats.anomalyParticipantCount}
                  sublabel={`累计异常节次 ${stats.totalAnomalySessions} 节（阈值 ${data!.config.anomalyThresholdMinutes} 分）`}
                  icon={RiAlertFill}
                  highlightError
                />
              </div>

              {/* Filter Bar */}
              <section className="rounded-3xl border border-separator-border bg-background-primary-default p-5 shadow-xs">
                <div className="flex flex-wrap items-end gap-4">
                  <div className="w-full sm:w-52">
                    <Select
                      label="批次筛选"
                      size="sm"
                      selectedKey={selectedBatchId}
                      onSelectionChange={(key) =>
                        setSelectedBatchId(String(key))
                      }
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
                  </div>

                  <div className="w-full sm:w-44">
                    <Select
                      label="组别筛选"
                      size="sm"
                      selectedKey={selectedGroup}
                      onSelectionChange={(key) =>
                        setSelectedGroup(String(key))
                      }
                    >
                      <SelectItem id="ALL" textValue="全部组别">
                        全部组别
                      </SelectItem>
                      <SelectItem id="G1" textValue="组 1（TherAIssist）">
                        组 1（TherAIssist）
                      </SelectItem>
                      <SelectItem id="G2" textValue="组 2（倾心平台）">
                        组 2（倾心平台）
                      </SelectItem>
                      <SelectItem id="G3" textValue="组 3（安静休息）">
                        组 3（安静休息）
                      </SelectItem>
                    </Select>
                  </div>

                  <div className="min-w-[200px] flex-1">
                    <Input
                      label="搜索编号或备注"
                      size="small"
                      placeholder="输入编号前缀或关键词…"
                      leadingIcon={RiSearchLine}
                      value={searchQuery}
                      onChange={setSearchQuery}
                    />
                  </div>

                  <div className="flex h-9 items-center pb-0.5">
                    <Checkbox
                      size="sm"
                      isSelected={onlyAnomalies}
                      onChange={setOnlyAnomalies}
                    >
                      仅看时序异常
                    </Checkbox>
                  </div>
                </div>
              </section>

              {/* Participants Progress Table */}
              <section className="rounded-3xl border border-separator-border bg-background-primary-default p-6 shadow-xs">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-title-3-semibold text-text-primary">
                    被试进度与时序核查明细（{participants.length} 人）
                  </h2>
                  <span className="text-caption-1-regular text-text-secondary">
                    导出按钮自动应用当前所选批次筛选（
                    {selectedBatchId === "ALL"
                      ? "全部批次"
                      : batches.find((b) => b.id === selectedBatchId)?.name ??
                        ""}
                    ）。
                  </span>
                </div>

                <div className="overflow-x-auto rounded-2xl border border-separator-border">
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
                                row.hasAnomaly &&
                                  "bg-background-tertiary-error/25",
                              )}
                            >
                              <td>
                                <div className="space-y-0.5">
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
                                  <Chip
                                    variant="caption"
                                    color={statusMeta.color}
                                  >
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
                                      className="inline-flex items-center gap-0.5 rounded-lg border border-separator-border bg-background-secondary-default/50 px-1 py-0.5"
                                    >
                                      <span className="px-0.5 text-caption-2-semibold text-text-secondary tabular-nums">
                                        S{s.sessionNumber}
                                      </span>
                                      <StepMiniPill
                                        label="前"
                                        status={s.pre.status}
                                      />
                                      <StepMiniPill
                                        label="干"
                                        status={s.intervention.status}
                                      />
                                      <StepMiniPill
                                        label="后"
                                        status={s.post.status}
                                      />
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
                              <td>{renderAnomalyBadges(row)}</td>
                              <td>
                                {row.hasActiveSession ? (
                                  <div className="flex flex-col items-start gap-1">
                                    <span className="inline-flex items-center gap-1.5 text-caption-1-medium text-text-primary">
                                      <StatusDot color="green" />
                                      在线
                                    </span>
                                    <Button
                                      variant="secondary"
                                      size="xs"
                                      leadingIcon={RiLogoutCircleRLine}
                                      onClick={() =>
                                        void handleReleaseSession(
                                          row.id,
                                          row.code,
                                        )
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
                                  onClick={() => setDetailParticipantId(row.id)}
                                >
                                  查看详情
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
            </TabPanel>

            {/* Tab 2: Participant Code Manager */}
            <TabPanel id="participants" className="pt-2">
              <ParticipantsManagerTab
                batches={batches}
                participants={participants}
                onRefresh={() => fetchOverview(true)}
                onReleaseSession={handleReleaseSession}
              />
            </TabPanel>

            {/* Tab 3: Platform Config & Batches */}
            <TabPanel id="config" className="pt-2">
              <ConfigBatchesTab
                key={`${data!.config.group1Url}-${data!.config.group2Url}-${data!.config.anomalyThresholdMinutes}-${data!.config.anomalyMode}-${data!.config.group3MinWaitSeconds}-${batches.map((b) => `${b.id}:${b.sessionOrder.join(",")}:${b.followUpOpenAt ?? ""}:${b.isDefault}`).join("|")}`}
                config={data!.config}
                batches={batches}
                onRefresh={() => fetchOverview(true)}
              />
            </TabPanel>
          </Tabs>
        </PageTransition>
      </main>

      <ParticipantDetailModal
        participant={detailParticipant}
        isOpen={Boolean(detailParticipant)}
        onOpenChange={(open) => {
          if (!open) setDetailParticipantId(null);
        }}
        onReleaseSession={handleReleaseSession}
        onVoidSuccess={() => fetchOverview(true)}
      />
    </div>
  );
}
