"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  RiAlertFill,
  RiArrowDownSLine,
  RiCheckDoubleLine,
  RiCheckboxCircleFill,
  RiDashboardLine,
  RiDownload2Line,
  RiErrorWarningFill,
  RiFileCodeLine,
  RiFileExcel2Line,
  RiGroupLine,
  RiLogoutBoxRLine,
  RiPulseLine,
  RiRefreshLine,
  RiSearchLine,
  RiSettings3Line,
  RiUserSettingsLine,
} from "@remixicon/react";
import { ThemeToggle } from "@/components/application/theme/theme-toggle";
import { Button } from "@/components/base/buttons/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import {
  Dropdown,
  DropdownGroup,
  DropdownPopover,
  DropdownTrigger,
} from "@/components/base/dropdown/dropdown";
import { Input } from "@/components/base/input/input";
import { Select, SelectItem } from "@/components/base/select/select";
import { Skeleton, SkeletonText } from "@/components/base/skeleton/skeleton";
import { Tab, TabList, TabPanel, Tabs } from "@/components/base/tabs/tabs";
import { toast } from "@/components/base/toast/toast";
import { PageTransition } from "@/components/foundations/motion/page-transition";
import { AdminOverviewTable } from "@/components/admin/admin-overview-table";
import { ConfigBatchesTab } from "@/components/admin/config-batches-tab";
import { ParticipantDetailModal } from "@/components/admin/participant-detail-modal";
import { ParticipantsManagerTab } from "@/components/admin/participants-manager-tab";
import type {
  AdminOverviewResponse,
  AdminParticipantRow,
} from "@/components/admin/types";
import { SzuEmblem } from "@/components/study/szu-brand";
import { cx } from "@/utils/cx";

function KpiCard({
  label,
  value,
  meta,
  icon: Icon,
  highlightError = false,
}: {
  label: string;
  value: number;
  meta?: string;
  icon: typeof RiGroupLine;
  highlightError?: boolean;
}) {
  const isError = highlightError && value > 0;
  return (
    <div
      className={cx(
        "rounded-3xl border p-5 shadow-xs transition-colors",
        isError
          ? "border-border-error-default bg-background-tertiary-error/45"
          : "border-separator-border bg-background-primary-default",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-body-2-medium text-text-secondary">{label}</p>
        <span
          className={cx(
            "flex size-9 items-center justify-center rounded-xl",
            isError
              ? "bg-notification-error-background text-notification-error-foreground"
              : "bg-brand-szu-surface text-brand-szu",
          )}
        >
          <Icon className="size-4" aria-hidden />
        </span>
      </div>
      <div className="mt-3 flex items-baseline justify-between gap-2">
        <p
          className={cx(
            "text-display-4-semibold tabular-nums",
            isError ? "text-text-error-primary" : "text-text-primary",
          )}
        >
          {value}
        </p>
        {meta ? (
          <span className="text-caption-1-medium text-text-tertiary tabular-nums">
            {meta}
          </span>
        ) : null}
      </div>
    </div>
  );
}

export interface AdminDashboardProps {
  initialData?: AdminOverviewResponse;
}

export function AdminDashboard({ initialData }: AdminDashboardProps) {
  const router = useRouter();
  const [data, setData] = useState<AdminOverviewResponse | null>(
    initialData ?? null,
  );
  const [loading, setLoading] = useState(!initialData);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<string>("overview");
  const [exportOpen, setExportOpen] = useState(false);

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

  const abortRef = useRef<AbortController | null>(null);
  const hasDataRef = useRef<boolean>(Boolean(initialData));
  const skipInitialFetchRef = useRef<boolean>(Boolean(initialData));

  const fetchOverview = useCallback(
    async (silent = false) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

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
          signal: controller.signal,
        });

        if (res.status === 401) {
          router.replace("/admin/login");
          return;
        }

        const payload = (await res.json().catch(() => ({}))) as
          | AdminOverviewResponse
          | { error?: string };

        if (controller.signal.aborted) return;

        if (!res.ok) {
          setError(
            ("error" in payload && payload.error) || "无法加载管理端总览数据。",
          );
          setLoading(false);
          setRefreshing(false);
          return;
        }

        hasDataRef.current = true;
        setData(payload as AdminOverviewResponse);
        setLoading(false);
        setRefreshing(false);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setError("网络连接异常，无法获取管理端数据。");
        setLoading(false);
        setRefreshing(false);
      }
    },
    [router, selectedBatchId, selectedGroup, searchQuery, onlyAnomalies],
  );

  useEffect(() => {
    const isDefaultFilters =
      selectedBatchId === "ALL" &&
      selectedGroup === "ALL" &&
      searchQuery.trim() === "" &&
      !onlyAnomalies;

    if (skipInitialFetchRef.current && isDefaultFilters) {
      skipInitialFetchRef.current = false;
      return;
    }
    skipInitialFetchRef.current = false;

    const timer = window.setTimeout(() => {
      void fetchOverview(hasDataRef.current);
    }, 150);

    return () => {
      window.clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, [selectedBatchId, selectedGroup, searchQuery, onlyAnomalies, fetchOverview]);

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

  if (!data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background-full p-6">
        <div className="max-w-md rounded-3xl border border-border-error-default bg-background-primary-default p-8 text-center">
          <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-notification-error-background text-notification-error-foreground">
            <RiErrorWarningFill className="size-6" aria-hidden />
          </span>
          <h1 className="text-title-2-semibold text-text-primary">
            管理端加载失败
          </h1>
          <p className="mt-2 text-body-regular text-text-secondary">
            {error || "无法获取管理端数据，请重新加载。"}
          </p>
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

  const { stats, batches, participants, config } = data;
  const scopeLabel =
    selectedBatchId === "ALL"
      ? "全部批次"
      : batches.find((b) => b.id === selectedBatchId)?.name ?? "已选批次";

  return (
    <div className="min-h-screen bg-background-full text-text-primary">
      {/* Sticky Frosted-Glass Navbar */}
      <header className="sticky top-0 z-30 border-b border-separator-border bg-background-primary-default/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <SzuEmblem size="md" />
            <div className="min-w-0">
              <h1 className="truncate text-headline-semibold text-text-primary">
                主试管理控制台
              </h1>
              <p className="truncate text-body-2-medium text-text-secondary">
                深圳大学心理学院
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ThemeToggle appearance="segmented" size="small" />

            <Dropdown isOpen={exportOpen} onOpenChange={setExportOpen}>
              <DropdownTrigger className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border-button-default bg-background-primary-default px-3 text-body-medium text-text-primary shadow-2xs transition-colors hover:bg-background-secondary-hover">
                <RiDownload2Line className="size-4 text-text-secondary" aria-hidden />
                <span>导出数据</span>
                <RiArrowDownSLine
                  className={cx(
                    "size-4 text-text-tertiary transition-transform",
                    exportOpen && "rotate-180",
                  )}
                  aria-hidden
                />
              </DropdownTrigger>
              <DropdownPopover
                aria-label="数据导出格式"
                placement="bottom end"
                variant="compact"
                className="w-56"
              >
                <DropdownGroup label={`导出范围：${scopeLabel}`}>
                  <a
                    href={buildExportUrl("summary-csv")}
                    download
                    onClick={() => setExportOpen(false)}
                    className="flex items-center gap-2.5 rounded-2lg px-2.5 py-2 text-body-medium text-text-primary transition-colors hover:bg-background-secondary-hover"
                  >
                    <RiFileExcel2Line className="size-4 text-text-secondary" aria-hidden />
                    <span>汇总 CSV</span>
                  </a>
                  <a
                    href={buildExportUrl("details-csv")}
                    download
                    onClick={() => setExportOpen(false)}
                    className="flex items-center gap-2.5 rounded-2lg px-2.5 py-2 text-body-medium text-text-primary transition-colors hover:bg-background-secondary-hover"
                  >
                    <RiDownload2Line className="size-4 text-text-secondary" aria-hidden />
                    <span>明细 CSV</span>
                  </a>
                  <a
                    href={buildExportUrl("json")}
                    download
                    onClick={() => setExportOpen(false)}
                    className="flex items-center gap-2.5 rounded-2lg px-2.5 py-2 text-body-medium text-text-primary transition-colors hover:bg-background-secondary-hover"
                  >
                    <RiFileCodeLine className="size-4 text-text-secondary" aria-hidden />
                    <span>完整 JSON</span>
                  </a>
                </DropdownGroup>
              </DropdownPopover>
            </Dropdown>

            <Button
              variant="secondary"
              size="small"
              leadingIcon={RiRefreshLine}
              disabled={refreshing}
              onClick={() => void fetchOverview(true)}
              className="h-9 rounded-xl px-3 text-body-medium"
            >
              {refreshing ? "刷新中…" : "刷新"}
            </Button>

            <Button
              variant="secondary"
              size="small"
              leadingIcon={RiLogoutBoxRLine}
              disabled={loggingOut}
              onClick={() => void handleLogout()}
              className="h-9 rounded-xl px-3 text-body-medium"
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
              {error ? (
                <div
                  role="alert"
                  className="flex items-center justify-between gap-3 rounded-2xl border border-border-error-default bg-background-tertiary-error px-4 py-3"
                >
                  <span className="inline-flex items-center gap-2 text-body-medium text-text-error-primary">
                    <RiErrorWarningFill className="size-4 shrink-0" aria-hidden />
                    {error}
                  </span>
                  <Button
                    variant="secondary"
                    size="xs"
                    onClick={() => void fetchOverview(true)}
                  >
                    重试
                  </Button>
                </div>
              ) : null}

              {/* KPI Grid */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <KpiCard
                  label="总被试"
                  value={stats.totalParticipants}
                  icon={RiGroupLine}
                />
                <KpiCard
                  label="活跃会话"
                  value={stats.activeSessionsCount}
                  meta="30 分钟内"
                  icon={RiPulseLine}
                />
                <KpiCard
                  label="已完成基线"
                  value={stats.completedBaselineCount}
                  icon={RiCheckboxCircleFill}
                />
                <KpiCard
                  label="已完成后测"
                  value={stats.completedPostTestCount}
                  icon={RiCheckDoubleLine}
                />
                <KpiCard
                  label="时序异常"
                  value={stats.anomalyParticipantCount}
                  meta={`${stats.totalAnomalySessions} 节 · ${config.anomalyThresholdMinutes} 分`}
                  icon={RiAlertFill}
                  highlightError
                />
              </div>

              {/* Filter Bar */}
              <section className="rounded-3xl border border-separator-border bg-background-primary-default p-4 shadow-xs sm:p-5">
                <div className="flex flex-wrap items-end gap-3.5">
                  <div className="w-full sm:w-52">
                    <Select
                      label="批次"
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
                      label="组别"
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

              {/* Progress & Timing Audit Table */}
              <AdminOverviewTable
                participants={participants}
                anomalyMode={config.anomalyMode}
                scopeLabel={scopeLabel}
                refreshing={refreshing}
                onReleaseSession={handleReleaseSession}
                onViewDetail={setDetailParticipantId}
              />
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
                key={`${config.group1Url}-${config.group2Url}-${config.anomalyThresholdMinutes}-${config.anomalyMode}-${config.group3MinWaitSeconds}-${batches.map((b) => `${b.id}:${b.sessionOrder.join(",")}:${b.followUpOpenAt ?? ""}:${b.isDefault}`).join("|")}`}
                config={config}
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
