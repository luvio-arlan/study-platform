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
  RiFileShield2Line,
  RiGroupLine,
  RiLogoutBoxRLine,
  RiPulseLine,
  RiRefreshLine,
  RiSettings3Line,
  RiUserSettingsLine,
} from "@remixicon/react";
import { ThemeToggle } from "@/components/application/theme/theme-toggle";
import { Button } from "@/components/base/buttons/button";
import {
  Dropdown,
  DropdownDivider,
  DropdownGroup,
  DropdownPopover,
  DropdownTrigger,
} from "@/components/base/dropdown/dropdown";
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
  DeleteParticipantResponse,
} from "@/components/admin/types";
import { SzuEmblem } from "@/components/study/szu-brand";
import { cx } from "@/utils/cx";

function KpiCard({
  label,
  value,
  meta,
  icon: Icon,
}: {
  label: string;
  value: number;
  meta?: string;
  icon: typeof RiGroupLine;
}) {
  return (
    <div className="rounded-2xl border border-separator-border bg-background-primary-default p-4 shadow-2xs">
      <div className="flex items-center justify-between gap-2">
        <p className="text-body-2-medium text-text-secondary">{label}</p>
        <span className="flex size-8 items-center justify-center rounded-lg border border-separator-border bg-background-secondary-default text-foreground-icon-secondary">
          <Icon className="size-4" aria-hidden />
        </span>
      </div>
      <div className="mt-3 flex items-baseline justify-between gap-2">
        <p className="text-title-1-semibold text-text-primary tabular-nums">{value}</p>
        {meta ? <span className="text-caption-1-medium text-text-tertiary tabular-nums">{meta}</span> : null}
      </div>
    </div>
  );
}

function AnomalyKpiCard({
  value,
  meta,
  active,
  onToggle,
}: {
  value: number;
  meta: string;
  active: boolean;
  onToggle: () => void;
}) {
  const highlighted = value > 0 || active;
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onToggle}
      className={cx(
        "cursor-pointer rounded-2xl border p-4 text-left shadow-2xs transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring",
        highlighted
          ? "border-border-error-default bg-background-tertiary-error/45"
          : "border-separator-border bg-background-primary-default hover:bg-background-primary-hover",
        active && "ring-2 ring-border-error-default/25",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className={cx("text-body-2-medium", highlighted ? "text-text-error-primary" : "text-text-secondary")}>
          时序异常{active ? " · 已筛选" : ""}
        </p>
        <span
          className={cx(
            "flex size-8 items-center justify-center rounded-lg border",
            highlighted
              ? "border-border-error-default/40 bg-status-rose-background text-status-rose-text"
              : "border-separator-border bg-background-secondary-default text-foreground-icon-secondary",
          )}
        >
          <RiAlertFill className="size-4" aria-hidden />
        </span>
      </div>
      <div className="mt-3 flex items-baseline justify-between gap-2">
        <p className={cx("text-title-1-semibold tabular-nums", highlighted ? "text-text-error-primary" : "text-text-primary")}>
          {value}
        </p>
        <span className="text-caption-1-medium text-text-tertiary tabular-nums">{meta}</span>
      </div>
    </button>
  );
}

function SpinningRefreshIcon({ className }: { className?: string }) {
  return <RiRefreshLine className={cx(className, "animate-spin")} aria-hidden />;
}

type ExportFormat =
  | "summary-csv"
  | "details-csv"
  | "json"
  | "consent-csv"
  | "consent-json";

interface ExportMenuItem {
  format: ExportFormat;
  title: string;
  caption: string;
  icon: typeof RiFileExcel2Line;
}

const RESEARCH_EXPORT_ITEMS: readonly ExportMenuItem[] = [
  { format: "summary-csv", title: "汇总 CSV", caption: "每位被试一行，含各阶段量表得分与时序摘要", icon: RiFileExcel2Line },
  { format: "details-csv", title: "明细 CSV", caption: "逐条问卷与干预原始作答（含作废审计记录）", icon: RiDownload2Line },
  { format: "json", title: "完整 JSON", caption: "完整结构化数据与当前平台参数快照", icon: RiFileCodeLine },
];

const CONSENT_EXPORT_ITEMS: readonly ExportMenuItem[] = [
  { format: "consent-csv", title: "签署记录 CSV", caption: "编号＋签署时间＋版本号，独立于问卷数据", icon: RiFileShield2Line },
  { format: "consent-json", title: "签署记录 JSON", caption: "独立结构化签署审计记录", icon: RiFileCodeLine },
];

export interface AdminDashboardProps {
  initialData?: AdminOverviewResponse;
}

export function AdminDashboard({ initialData }: AdminDashboardProps) {
  const router = useRouter();
  const [data, setData] = useState<AdminOverviewResponse | null>(initialData ?? null);
  const [loading, setLoading] = useState(!initialData);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<string>("overview");
  const [exportOpen, setExportOpen] = useState(false);

  const [overviewBatchId, setOverviewBatchId] = useState<string>("ALL");
  const [overviewGroup, setOverviewGroup] = useState<string>("ALL");
  const [overviewSearch, setOverviewSearch] = useState<string>("");
  const [onlyAnomalies, setOnlyAnomalies] = useState<boolean>(false);

  const [detailParticipantId, setDetailParticipantId] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const skipInitialFetchRef = useRef<boolean>(Boolean(initialData));

  const fetchOverview = useCallback(
    async (silent = false) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      if (silent) setRefreshing(true);
      else setLoading(true);
      setError(null);

      try {
        const res = await fetch("/api/admin/overview", {
          method: "GET",
          cache: "no-store",
          signal: controller.signal,
        });
        if (res.status === 401) {
          router.replace("/admin/login");
          return;
        }
        const payload = (await res.json().catch(() => ({}))) as AdminOverviewResponse | { error?: string };
        if (controller.signal.aborted) return;
        if (!res.ok) {
          const message = ("error" in payload && payload.error) || "无法加载管理端总览数据。";
          setError(message);
          toast.error("刷新管理端数据失败", { description: message });
          setLoading(false);
          setRefreshing(false);
          return;
        }
        setData(payload as AdminOverviewResponse);
        setLoading(false);
        setRefreshing(false);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError("网络连接异常，无法获取管理端数据。");
        toast.error("网络连接异常", { description: "无法获取管理端数据，请稍后重试。" });
        setLoading(false);
        setRefreshing(false);
      }
    },
    [router],
  );

  useEffect(() => {
    if (skipInitialFetchRef.current) {
      skipInitialFetchRef.current = false;
      return;
    }
    void fetchOverview(false);
    return () => { abortRef.current?.abort(); };
  }, [fetchOverview]);

  const handleReleaseSession = async (participantId: string, code: string) => {
    try {
      const res = await fetch(`/api/admin/participants/${participantId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ releaseSession: true }),
      });
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (res.status === 401) {
        toast.error("登录会话已过期", { description: "请重新登录主试管理端。" });
        router.replace("/admin/login");
        return;
      }
      if (!res.ok) {
        toast.error("释放会话失败", { description: payload.error || "请稍后重试。" });
        return;
      }
      toast.success(`已释放 ${code} 的活跃会话`, { description: "该被试现在可在新设备上重新登录。" });
      await fetchOverview(true);
    } catch {
      toast.error("网络异常，释放失败");
    }
  };

  const handleDeleteParticipant = async (participantId: string, code: string): Promise<boolean> => {
    try {
      const res = await fetch(`/api/admin/participants/${participantId}`, {
        method: "DELETE",
        cache: "no-store",
      });
      const payload = (await res.json().catch(() => ({}))) as Partial<DeleteParticipantResponse> & { error?: string };
      if (res.status === 401) {
        toast.error("登录会话已过期", { description: "请重新登录主试管理端。" });
        router.replace("/admin/login");
        return false;
      }
      if (!res.ok) {
        toast.error(`删除编号 ${code} 失败`, { description: payload.error || "请稍后重试。" });
        return false;
      }
      toast.success(`已删除编号 ${payload.deletedCode ?? code}`);
      if (detailParticipantId === participantId) setDetailParticipantId(null);
      await fetchOverview(true);
      return true;
    } catch {
      toast.error("网络异常，删除失败");
      return false;
    }
  };

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      const res = await fetch("/api/admin/auth/logout", { method: "POST", cache: "no-store" });
      if (!res.ok) {
        throw new Error("logout failed");
      }
      toast.success("已退出主试管理端");
      router.push("/admin/login");
      router.refresh();
    } catch {
      toast.error("退出登录失败", { description: "请检查网络后重试。" });
      setLoggingOut(false);
    }
  };

  const detailParticipant: AdminParticipantRow | null = useMemo(
    () => (detailParticipantId && data ? data.participants.find((p) => p.id === detailParticipantId) ?? null : null),
    [detailParticipantId, data],
  );

  const filteredOverviewParticipants = useMemo(() => {
    if (!data) return [];
    const q = overviewSearch.trim().toLowerCase();
    return data.participants.filter((row) => {
      if (overviewBatchId !== "ALL" && row.batchId !== overviewBatchId) return false;
      if (overviewGroup !== "ALL" && row.group !== overviewGroup) return false;
      if (onlyAnomalies && !row.hasAnomaly) return false;
      if (q && !row.code.toLowerCase().includes(q) && !(row.notes ?? "").toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data, overviewBatchId, overviewGroup, overviewSearch, onlyAnomalies]);

  const filteredOverviewStats = useMemo(() => {
    const list = filteredOverviewParticipants;
    const total = list.length;
    const completedBaselineCount = list.filter((p) => p.progress.baseline.status === "COMPLETED").length;
    const completedPostTestCount = list.filter((p) => p.progress.postTest.status === "COMPLETED").length;
    return {
      totalParticipants: total,
      activeSessionsCount: list.filter((p) => p.hasActiveSession).length,
      completedBaselineCount,
      completedPostTestCount,
      anomalyParticipantCount: list.filter((p) => p.hasAnomaly).length,
      totalAnomalySessions: list.reduce((sum, p) => sum + p.anomalyCount, 0),
      baselinePercent: total > 0 ? Math.round((completedBaselineCount / total) * 100) : 0,
      postTestPercent: total > 0 ? Math.round((completedPostTestCount / total) * 100) : 0,
    };
  }, [filteredOverviewParticipants]);

  const resetOverviewFilters = () => {
    setOverviewBatchId("ALL");
    setOverviewGroup("ALL");
    setOverviewSearch("");
    setOnlyAnomalies(false);
  };

  const buildExportUrl = (format: ExportFormat) => {
    const params = new URLSearchParams({ format });
    if (overviewBatchId !== "ALL") params.set("batchId", overviewBatchId);
    return `/api/admin/export?${params.toString()}`;
  };

  const handleExport = async (format: ExportFormat) => {
    setExportOpen(false);
    try {
      const res = await fetch(buildExportUrl(format), { cache: "no-store" });
      if (res.status === 401) {
        toast.error("登录会话已过期", { description: "请重新登录主试管理端。" });
        router.replace("/admin/login");
        return;
      }
      if (!res.ok) {
        const payload = (await res.json().catch(() => ({}))) as { error?: string };
        toast.error("导出失败", { description: payload.error || "请稍后重试。" });
        return;
      }

      const disposition = res.headers.get("Content-Disposition") ?? "";
      const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition);
      const filename = match
        ? decodeURIComponent(match[1])
        : `study-export-${format}`;

      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
    } catch {
      toast.error("网络异常，导出失败");
    }
  };

  if (loading && !data) {
    return (
      <div className="min-h-screen bg-background-full px-4 py-10 sm:px-8">
        <div className="mx-auto max-w-7xl space-y-6">
          <Skeleton className="h-14 w-full rounded-2xl" />
          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-24 w-full rounded-2xl" />
            ))}
          </div>
          <div className="rounded-2xl border border-separator-border bg-background-primary-default p-6">
            <SkeletonText lines={5} />
          </div>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background-full p-6">
        <div className="max-w-md rounded-2xl border border-border-error-default bg-background-primary-default p-8 text-center">
          <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-notification-error-background text-notification-error-foreground">
            <RiErrorWarningFill className="size-6" aria-hidden />
          </span>
          <h1 className="text-title-2-semibold text-text-primary">管理端加载失败</h1>
          <p className="mt-2 text-body-regular text-text-secondary">{error || "无法获取管理端数据，请重新加载。"}</p>
          <div className="mt-6 flex justify-center gap-3">
            <Button variant="primary" leadingIcon={RiRefreshLine} onClick={() => void fetchOverview(false)}>重新加载</Button>
            <Button variant="secondary" onClick={() => router.push("/admin/login")}>返回登录</Button>
          </div>
        </div>
      </div>
    );
  }

  const { stats, batches, participants, config } = data;
  const scopeLabel =
    overviewBatchId === "ALL"
      ? "全部批次"
      : batches.find((b) => b.id === overviewBatchId)?.name ?? "已选批次";

  return (
    <div className="min-h-screen bg-background-full text-text-primary">
      <header className="sticky top-0 z-30 border-b border-separator-border bg-background-primary-default/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <SzuEmblem size="sm" />
            <h1 className="truncate text-headline-semibold text-text-primary">主试管理控制台</h1>
            <span aria-hidden className="hidden h-4 w-px bg-separator-border-strong sm:block" />
            <span className="hidden truncate text-body-2-medium text-text-secondary sm:inline">深圳大学心理学院</span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Dropdown isOpen={exportOpen} onOpenChange={setExportOpen}>
              <DropdownTrigger className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-2lg border border-border-button-default bg-background-primary-default px-3 text-body-medium text-text-primary shadow-2xs outline-none transition-colors hover:border-border-button-hover hover:bg-background-primary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                <RiDownload2Line className="size-4 text-foreground-icon-secondary" aria-hidden />
                <span className="hidden sm:inline">导出数据</span>
                <RiArrowDownSLine className={cx("size-4 text-text-tertiary transition-transform duration-200", exportOpen && "rotate-180")} aria-hidden />
              </DropdownTrigger>
              <DropdownPopover aria-label="数据导出格式" placement="bottom end" variant="compact" className="w-72">
                <p className="px-2 pt-1 text-caption-1-medium text-text-tertiary">
                  导出范围：{scopeLabel}
                </p>
                <DropdownGroup label="研究数据导出（不含签署记录）">
                  {RESEARCH_EXPORT_ITEMS.map(({ format, title, caption, icon: ItemIcon }) => (
                    <button
                      key={format}
                      type="button"
                      onClick={() => void handleExport(format)}
                      className="flex w-full cursor-pointer items-start gap-2.5 rounded-2lg px-2.5 py-2 text-start outline-none transition-colors hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring"
                    >
                      <ItemIcon className="mt-0.5 size-4 shrink-0 text-foreground-icon-secondary" aria-hidden />
                      <span className="min-w-0">
                        <span className="block text-body-medium text-text-primary">{title}</span>
                        <span className="block text-caption-1-regular text-text-tertiary">{caption}</span>
                      </span>
                    </button>
                  ))}
                </DropdownGroup>
                <DropdownDivider />
                <DropdownGroup label="知情同意签署记录（独立导出）">
                  {CONSENT_EXPORT_ITEMS.map(({ format, title, caption, icon: ItemIcon }) => (
                    <button
                      key={format}
                      type="button"
                      onClick={() => void handleExport(format)}
                      className="flex w-full cursor-pointer items-start gap-2.5 rounded-2lg px-2.5 py-2 text-start outline-none transition-colors hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring"
                    >
                      <ItemIcon className="mt-0.5 size-4 shrink-0 text-foreground-icon-secondary" aria-hidden />
                      <span className="min-w-0">
                        <span className="block text-body-medium text-text-primary">{title}</span>
                        <span className="block text-caption-1-regular text-text-tertiary">{caption}</span>
                      </span>
                    </button>
                  ))}
                </DropdownGroup>
              </DropdownPopover>
            </Dropdown>

            <Button variant="secondary" size="medium" leadingIcon={refreshing ? SpinningRefreshIcon : RiRefreshLine} disabled={refreshing} onClick={() => void fetchOverview(true)}>
              <span className="hidden sm:inline">{refreshing ? "刷新中…" : "刷新"}</span>
            </Button>

            <ThemeToggle appearance="segmented" size="small" />
            <span aria-hidden className="hidden h-5 w-px bg-separator-border sm:block" />

            <Button variant="secondary" size="medium" leadingIcon={RiLogoutBoxRLine} disabled={loggingOut} onClick={() => void handleLogout()}>
              <span className="hidden sm:inline">退出</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <PageTransition variant="fade">
          <Tabs selectedKey={activeTab} onSelectionChange={(key) => setActiveTab(String(key))}>
            <TabList aria-label="管理端功能导航">
              <Tab id="overview" icon={RiDashboardLine} count={stats.totalParticipants}>进度与异常总览</Tab>
              <Tab id="participants" icon={RiUserSettingsLine} count={stats.totalParticipants}>编号管理</Tab>
              <Tab id="config" icon={RiSettings3Line} count={batches.length}>平台与批次配置</Tab>
            </TabList>

            <TabPanel id="overview" className="space-y-5 pt-2">
              {error ? (
                <div role="alert" className="flex items-center justify-between gap-3 rounded-2xl border border-border-error-default bg-background-tertiary-error px-4 py-3">
                  <span className="inline-flex items-center gap-2 text-body-medium text-text-error-primary">
                    <RiErrorWarningFill className="size-4 shrink-0" aria-hidden />
                    {error}
                  </span>
                  <Button variant="secondary" size="xs" onClick={() => void fetchOverview(true)}>重试</Button>
                </div>
              ) : null}

              <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
                <KpiCard label="总被试" value={filteredOverviewStats.totalParticipants} icon={RiGroupLine} />
                <KpiCard label="活跃会话" value={filteredOverviewStats.activeSessionsCount} meta="30 分钟内" icon={RiPulseLine} />
                <KpiCard label="已完成基线" value={filteredOverviewStats.completedBaselineCount} meta={`${filteredOverviewStats.baselinePercent}%`} icon={RiCheckboxCircleFill} />
                <KpiCard label="已完成后测" value={filteredOverviewStats.completedPostTestCount} meta={`${filteredOverviewStats.postTestPercent}%`} icon={RiCheckDoubleLine} />
                <AnomalyKpiCard
                  value={filteredOverviewStats.anomalyParticipantCount}
                  meta={`${filteredOverviewStats.totalAnomalySessions} 节 · ${config.anomalyThresholdMinutes} 分钟`}
                  active={onlyAnomalies}
                  onToggle={() => setOnlyAnomalies((prev) => !prev)}
                />
              </div>

              <AdminOverviewTable
                participants={filteredOverviewParticipants}
                totalCount={participants.length}
                batches={batches}
                selectedBatchId={overviewBatchId}
                onBatchChange={setOverviewBatchId}
                selectedGroup={overviewGroup}
                onGroupChange={setOverviewGroup}
                searchQuery={overviewSearch}
                onSearchChange={setOverviewSearch}
                onlyAnomalies={onlyAnomalies}
                onOnlyAnomaliesChange={setOnlyAnomalies}
                onResetFilters={resetOverviewFilters}
                anomalyMode={config.anomalyMode}
                scopeLabel={scopeLabel}
                refreshing={refreshing}
                onReleaseSession={handleReleaseSession}
                onViewDetail={setDetailParticipantId}
              />
            </TabPanel>

            <TabPanel id="participants" className="pt-2">
              <ParticipantsManagerTab
                batches={batches}
                participants={participants}
                onRefresh={() => fetchOverview(true)}
                onReleaseSession={handleReleaseSession}
                onViewDetail={setDetailParticipantId}
                onDeleteParticipant={handleDeleteParticipant}
                onUnauthorized={() => router.replace("/admin/login")}
              />
            </TabPanel>

            <TabPanel id="config" className="pt-2">
              <ConfigBatchesTab
                config={config}
                batches={batches}
                onRefresh={() => fetchOverview(true)}
                onUnauthorized={() => router.replace("/admin/login")}
              />
            </TabPanel>
          </Tabs>
        </PageTransition>
      </main>

      <ParticipantDetailModal
        participant={detailParticipant}
        isOpen={Boolean(detailParticipant)}
        onOpenChange={(open) => { if (!open) setDetailParticipantId(null); }}
        onReleaseSession={handleReleaseSession}
        onVoidSuccess={() => fetchOverview(true)}
        onDeleteParticipant={handleDeleteParticipant}
        onUnauthorized={() => router.replace("/admin/login")}
      />
    </div>
  );
}
