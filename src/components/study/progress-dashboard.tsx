"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  RiArrowDownSLine,
  RiArrowRightLine,
  RiAwardLine,
  RiCalendarScheduleLine,
  RiCheckboxCircleFill,
  RiErrorWarningFill,
  RiFileList3Line,
  RiLock2Line,
  RiRefreshLine,
} from "@remixicon/react";
import { StatusDot } from "@/components/base/badges/status-dot";
import { Button } from "@/components/base/buttons/button";
import { ProgressBar } from "@/components/base/progress/progress";
import { Skeleton, SkeletonText } from "@/components/base/skeleton/skeleton";
import { GroupBadge } from "@/components/study/group-badge";
import { StepCompletionModal } from "@/components/study/step-completion-modal";
import { StudyShell } from "@/components/study/study-shell";
import {
  stepToHref,
  type StudyProgressResponse,
} from "@/components/study/types";
import { buildCompletionGuide } from "@/domain/completion-guide";
import type {
  SessionProgressSummary,
  StepState,
} from "@/domain/state-machine";
import { cx } from "@/utils/cx";

function MilestoneCard({
  title,
  step,
  actionLabel,
  showLockReason = false,
  onStart,
}: {
  title: string;
  step: StepState;
  actionLabel: string;
  showLockReason?: boolean;
  onStart: (step: StepState) => void;
}) {
  const isAvailable = step.status === "AVAILABLE";
  const isCompleted = step.status === "COMPLETED";
  const isLocked = step.status === "LOCKED";

  return (
    <section
      className={cx(
        "rounded-2xl border px-6 py-5 transition-colors sm:px-7 sm:py-6",
        isAvailable
          ? "border-accent-border-strong bg-background-primary-default shadow-sm"
          : isCompleted
            ? "border-separator-border bg-background-primary-default"
            : "border-separator-border bg-background-secondary-default/60",
      )}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <div
            className={cx(
              "flex size-11 shrink-0 items-center justify-center rounded-xl border",
              isCompleted
                ? "border-transparent bg-status-lime-background text-status-lime-text"
                : isAvailable
                  ? "border-accent-border bg-accent-surface text-accent-text"
                  : "border-separator-border bg-background-tertiary-default text-text-tertiary",
            )}
          >
            {isCompleted ? (
              <RiCheckboxCircleFill className="size-5.5" aria-hidden />
            ) : isLocked ? (
              <RiLock2Line className="size-5" aria-hidden />
            ) : (
              <RiFileList3Line className="size-5" aria-hidden />
            )}
          </div>

          <div className="min-w-0 space-y-0.5">
            <h2
              className={cx(
                "text-title-3-semibold",
                isLocked ? "text-text-secondary" : "text-text-primary",
              )}
            >
              {title}
            </h2>
            {isAvailable ? (
              <p className="text-body-regular text-text-secondary">
                已解锁，点击右侧按钮开始作答。
              </p>
            ) : isCompleted ? (
              <p className="text-body-2-medium text-status-lime-text">已完成</p>
            ) : showLockReason && step.lockReason ? (
              <p className="inline-flex items-center gap-1.5 text-body-regular text-text-secondary">
                <RiCalendarScheduleLine
                  className="size-4 shrink-0 text-text-tertiary"
                  aria-hidden
                />
                {step.lockReason}
              </p>
            ) : (
              <p className="text-body-regular text-text-tertiary">未解锁</p>
            )}
          </div>
        </div>

        <div className="shrink-0">
          {isAvailable ? (
            <Button
              variant="primary"
              size="medium"
              trailingIcon={RiArrowRightLine}
              onClick={() => onStart(step)}
              className="h-10 w-full rounded-xl px-4 sm:w-auto"
            >
              {actionLabel}
            </Button>
          ) : isCompleted ? (
            <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-status-lime-background px-3.5 text-body-2-medium text-status-lime-text">
              <RiCheckboxCircleFill className="size-4" aria-hidden />
              已完成
            </span>
          ) : (
            <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-background-tertiary-default px-3.5 text-body-2-medium text-text-tertiary">
              <RiLock2Line className="size-3.5" aria-hidden />
              未解锁
            </span>
          )}
        </div>
      </div>
    </section>
  );
}

const SESSION_SUBSTEPS = [
  { key: "pre", index: "1", title: "节前测量", actionLabel: "开始节前测量" },
  {
    key: "intervention",
    index: "2",
    title: "干预环节",
    actionLabel: "进入干预环节",
  },
  { key: "post", index: "3", title: "节后测量", actionLabel: "开始节后测量" },
] as const;

function SessionStepper({
  session,
  onStart,
}: {
  session: SessionProgressSummary;
  onStart: (step: StepState) => void;
}) {
  return (
    <div className="grid gap-3 md:grid-cols-3">
      {SESSION_SUBSTEPS.map(({ key, index, title, actionLabel }) => {
        const step = session[key];
        const isAvailable = step.status === "AVAILABLE";
        const isCompleted = step.status === "COMPLETED";

        return (
          <div
            key={key}
            className={cx(
              "flex flex-col justify-between gap-4 rounded-xl border p-4 transition-colors",
              isAvailable
                ? "border-accent-border-strong bg-accent-surface shadow-2xs"
                : isCompleted
                  ? "border-separator-border bg-background-primary-default"
                  : "border-separator-border bg-background-secondary-default/50",
            )}
          >
            <div className="flex items-center gap-3">
              <span
                className={cx(
                  "flex size-7 shrink-0 items-center justify-center rounded-full text-body-2-semibold tabular-nums",
                  isCompleted
                    ? "bg-status-lime-background text-status-lime-text"
                    : isAvailable
                      ? "bg-accent-text text-accent-foreground"
                      : "bg-background-tertiary-default text-text-tertiary",
                )}
              >
                {isCompleted ? (
                  <RiCheckboxCircleFill className="size-4" aria-hidden />
                ) : (
                  index
                )}
              </span>
              <div className="min-w-0">
                <p
                  className={cx(
                    "text-body-semibold",
                    step.status === "LOCKED"
                      ? "text-text-secondary"
                      : "text-text-primary",
                  )}
                >
                  {title}
                </p>
                <p
                  className={cx(
                    "text-caption-1-medium",
                    isCompleted
                      ? "text-status-lime-text"
                      : isAvailable
                        ? "text-text-secondary"
                        : "text-text-tertiary",
                  )}
                >
                  {isCompleted ? "已完成" : isAvailable ? "当前步骤" : "未解锁"}
                </p>
              </div>
            </div>

            {isAvailable ? (
              <Button
                variant="primary"
                size="medium"
                trailingIcon={RiArrowRightLine}
                onClick={() => onStart(step)}
                className="h-9 w-full rounded-2lg"
              >
                {actionLabel}
              </Button>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function SessionCard({
  session,
  showTheme,
  onStart,
}: {
  session: SessionProgressSummary;
  showTheme: boolean;
  onStart: (step: StepState) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const sessionTitle = showTheme
    ? `第 ${session.sessionNumber} 节 · ${session.theme}`
    : `第 ${session.sessionNumber} 节`;

  const hasAvailable =
    session.pre.status === "AVAILABLE" ||
    session.intervention.status === "AVAILABLE" ||
    session.post.status === "AVAILABLE";

  // Active session: expanded and crisp obsidian-bordered
  if (hasAvailable) {
    return (
      <section className="rounded-2xl border border-accent-border-strong bg-background-primary-default p-6 shadow-sm sm:p-7">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-title-3-semibold text-text-primary">
            {sessionTitle}
          </h3>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-separator-border bg-accent-surface px-3 py-1 text-caption-1-semibold text-accent-text">
            <StatusDot color="indigo" />
            进行中
          </span>
        </div>

        <SessionStepper session={session} onStart={onStart} />
      </section>
    );
  }

  // Completed session: collapsed one-line summary row, expandable on click
  if (session.isCompleted) {
    return (
      <section className="overflow-hidden rounded-2xl border border-separator-border bg-background-primary-default transition-colors">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-start outline-none transition-colors hover:bg-background-secondary-default/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring"
        >
          <div className="flex min-w-0 items-center gap-3">
            <RiCheckboxCircleFill
              className="size-5 shrink-0 text-status-lime-text"
              aria-hidden
            />
            <span className="truncate text-body-semibold text-text-primary">
              {sessionTitle}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <span className="text-body-2-medium text-status-lime-text">
              已完成
            </span>
            <RiArrowDownSLine
              className={cx(
                "size-4.5 text-text-tertiary transition-transform duration-200",
                expanded && "rotate-180",
              )}
              aria-hidden
            />
          </div>
        </button>

        {expanded ? (
          <div className="border-t border-separator-border px-5 py-4">
            <SessionStepper session={session} onStart={onStart} />
          </div>
        ) : null}
      </section>
    );
  }

  const isDailyLocked = Boolean(
    session.pre.status === "LOCKED" &&
      session.pre.lockReason?.includes("00:00"),
  );

  // Locked session: quiet compact row (highlight next-day unlock time when waiting for tomorrow)
  return (
    <section
      className={cx(
        "flex flex-col gap-2 rounded-2xl border px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4",
        isDailyLocked
          ? "border-separator-border bg-background-primary-default"
          : "border-separator-border bg-background-secondary-default/55",
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        {isDailyLocked ? (
          <RiCalendarScheduleLine
            className="size-4 shrink-0 text-accent-text"
            aria-hidden
          />
        ) : (
          <RiLock2Line
            className="size-4 shrink-0 text-text-tertiary"
            aria-hidden
          />
        )}
        <span
          className={cx(
            "truncate text-body-medium",
            isDailyLocked ? "text-text-primary" : "text-text-secondary",
          )}
        >
          {sessionTitle}
        </span>
      </div>
      <span
        className={cx(
          "shrink-0 text-caption-1-medium",
          isDailyLocked ? "text-accent-text" : "text-text-tertiary",
        )}
      >
        {isDailyLocked && session.pre.lockReason
          ? session.pre.lockReason
          : "未解锁"}
      </span>
    </section>
  );
}

export interface ProgressDashboardProps {
  initialData?: StudyProgressResponse;
}

export function ProgressDashboard({ initialData }: ProgressDashboardProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [data, setData] = useState<StudyProgressResponse | null>(
    initialData ?? null,
  );
  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState<string | null>(null);
  const submittedParam = searchParams.get("submitted");
  const [completedStepLabel, setCompletedStepLabel] = useState<string | null>(
    submittedParam,
  );
  const [prevSubmittedParam, setPrevSubmittedParam] = useState<string | null>(
    submittedParam,
  );
  if (submittedParam !== prevSubmittedParam) {
    setPrevSubmittedParam(submittedParam);
    if (submittedParam) {
      setCompletedStepLabel(submittedParam);
    }
  }

  const fetchProgress = useCallback(async (): Promise<{
    redirected?: boolean;
    data?: StudyProgressResponse;
    error?: string;
  }> => {
    try {
      const res = await fetch("/api/study/progress", {
        method: "GET",
        cache: "no-store",
      });
      if (res.status === 401) {
        return { redirected: true };
      }
      const payload = (await res
        .json()
        .catch(() => ({}))) as StudyProgressResponse & {
        error?: string;
      };
      if (!res.ok) {
        return {
          error: payload.error || "无法加载您的施测进度，请稍后重试。",
        };
      }
      return { data: payload };
    } catch {
      return { error: "网络连接异常，无法获取您的施测进度。" };
    }
  }, []);

  const reloadProgress = useCallback(async () => {
    setLoading(true);
    setError(null);
    const result = await fetchProgress();
    if (result.redirected) {
      router.replace("/");
      return;
    }
    if (result.error || !result.data) {
      setError(result.error ?? "无法加载您的施测进度。");
      setLoading(false);
      return;
    }
    setData(result.data);
    setLoading(false);
  }, [fetchProgress, router]);

  useEffect(() => {
    if (initialData) return;
    let active = true;
    fetchProgress().then((result) => {
      if (!active) return;
      if (result.redirected) {
        router.replace("/");
        return;
      }
      if (result.error || !result.data) {
        setError(result.error ?? "无法加载您的施测进度。");
        setLoading(false);
        return;
      }
      setData(result.data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [fetchProgress, initialData, router]);

  useEffect(() => {
    if (!submittedParam) return;
    router.replace("/progress");
  }, [submittedParam, router]);

  // Keep the client snapshot in sync with server-rendered refreshes.
  const [prevInitialData, setPrevInitialData] = useState(initialData);
  if (initialData !== prevInitialData) {
    setPrevInitialData(initialData);
    if (initialData) {
      setData(initialData);
      setLoading(false);
      setError(null);
    }
  }

  const hasTimeLock = useMemo(() => {
    if (!data) return false;
    return data.progress.steps.some(
      (step) => step.status === "LOCKED" && Boolean(step.lockReason),
    );
  }, [data]);

  // When a time lock exists, refresh progress as soon as the tab regains focus
  // so daily / post-test / follow-up unlocks appear without a manual reload.
  useEffect(() => {
    if (!hasTimeLock) return;
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void reloadProgress();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [hasTimeLock, reloadProgress]);

  const completionGuide = useMemo(() => {
    if (!completedStepLabel || !data) return null;
    return buildCompletionGuide(completedStepLabel, data.progress);
  }, [completedStepLabel, data]);

  const handleStartStep = (step: StepState) => {
    router.push(stepToHref(step.type, step.sessionNumber));
  };

  if (loading) {
    return (
      <StudyShell showLogout={false} maxWidthClassName="max-w-5xl">
        <div className="space-y-5">
          <div className="rounded-2xl border border-separator-border bg-background-primary-default p-7">
            <Skeleton className="h-8 w-56" />
            <SkeletonText lines={2} className="mt-4 max-w-xl" />
            <Skeleton className="mt-6 h-2.5 w-full rounded-full" />
          </div>
          <div className="rounded-2xl border border-separator-border bg-background-primary-default p-7">
            <Skeleton className="h-6 w-48" />
            <SkeletonText lines={2} className="mt-3" />
          </div>
        </div>
      </StudyShell>
    );
  }

  if (error || !data) {
    return (
      <StudyShell showLogout={false} maxWidthClassName="max-w-5xl">
        <div className="rounded-2xl border border-border-error-default bg-background-primary-default p-8 text-center">
          <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-status-rose-background text-status-rose-text">
            <RiErrorWarningFill className="size-6" aria-hidden />
          </span>
          <h1 className="text-title-2-semibold text-text-primary">
            加载进度失败
          </h1>
          <p className="mt-2 text-body-regular text-text-secondary">
            {error || "请重新登录后查看您的研究进度。"}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button
              variant="primary"
              leadingIcon={RiRefreshLine}
              onClick={() => void reloadProgress()}
            >
              重新加载
            </Button>
            <Button variant="secondary" onClick={() => router.push("/")}>
              返回首页
            </Button>
          </div>
        </div>
      </StudyShell>
    );
  }

  const { participant, progress } = data;
  const corePercent =
    progress.totalCoreSteps > 0
      ? Math.round(
          (progress.completedCoreSteps / progress.totalCoreSteps) * 100,
        )
      : 0;
  const completedSessionCount = progress.sessions.filter(
    (session) => session.isCompleted,
  ).length;
  const nextStep = progress.nextStep;
  const isAllCompleted = progress.overallStatus === "ALL_COMPLETED";
  const isWaitingFollowUp = progress.overallStatus === "POST_TEST_COMPLETED";
  const isWaitingPostTest =
    !nextStep &&
    progress.baseline.status === "COMPLETED" &&
    progress.postTest.status === "LOCKED" &&
    progress.sessions.length === 0;
  const nextDailyLockedStep =
    !nextStep && !isAllCompleted && !isWaitingFollowUp && !isWaitingPostTest
      ? (progress.steps.find(
          (step) =>
            step.status === "LOCKED" &&
            Boolean(step.lockReason?.includes("00:00")),
        ) ?? null)
      : null;

  return (
    <StudyShell participant={participant} maxWidthClassName="max-w-5xl">
      <div className="space-y-6">
        {/* Next Action Mission Spotlight Hero */}
        <section className="rounded-2xl border border-separator-border bg-background-primary-default p-6 shadow-xs sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <GroupBadge group={participant.group} />
              </div>
              <div className="space-y-1">
                <h1 className="text-title-1-semibold tracking-tight text-text-primary">
                  您好，
                  <span className="tabular-nums">{participant.code}</span>
                </h1>
                <p className="text-body-regular text-text-secondary">
                  {nextStep
                    ? `下一步：${nextStep.label}`
                    : isAllCompleted
                      ? "您已完成本研究全部测量与随访任务，衷心感谢您的参与！"
                      : isWaitingPostTest
                        ? progress.postTest.lockReason ||
                          "您已完成基线测量，后测（结束问卷）将在研究团队按批次开放后解锁。"
                        : nextDailyLockedStep
                          ? `今日章节已完成。${nextDailyLockedStep.lockReason}`
                          : "您已完成全部主流程任务，随访将在开放日期到达后自动解锁。"}
                </p>
              </div>
            </div>

            {nextStep ? (
              <Button
                variant="primary"
                trailingIcon={RiArrowRightLine}
                onClick={() => handleStartStep(nextStep)}
                className="h-11 shrink-0 rounded-xl px-5 text-body-semibold"
              >
                {`开始${nextStep.label}`}
              </Button>
            ) : isWaitingPostTest ? (
              <div className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl border border-separator-border bg-background-secondary-default px-4 text-body-semibold text-text-secondary">
                <RiCalendarScheduleLine className="size-5 text-accent-text" aria-hidden />
                等待后测开放
              </div>
            ) : nextDailyLockedStep ? (
              <div className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl border border-separator-border bg-background-secondary-default px-4 text-body-semibold text-text-secondary">
                <RiCalendarScheduleLine className="size-5 text-accent-text" aria-hidden />
                等待次日 00:00 解锁
              </div>
            ) : (
              <div className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-status-lime-background px-4 text-body-semibold text-status-lime-text">
                <RiAwardLine className="size-5" aria-hidden />
                {isAllCompleted
                  ? "全部完成"
                  : isWaitingFollowUp
                    ? "主流程已完成"
                    : "已完成"}
              </div>
            )}
          </div>

          <div className="mt-6 rounded-xl border border-separator-border bg-accent-surface px-5 py-4">
            <ProgressBar
              label="主流程进度"
              value={corePercent}
              valueLabel={`${progress.completedCoreSteps} / ${progress.totalCoreSteps}`}
              size="md"
            />
          </div>
        </section>

        {/* Visual Journey Timeline */}
        <MilestoneCard
          title="基线测量"
          step={progress.baseline}
          actionLabel="开始基线测量"
          onStart={handleStartStep}
        />

        {/* Configured Sessions */}
        {progress.sessions.length > 0 ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between px-1 pt-1">
              <h2 className="text-headline-semibold text-text-primary">
                阶段干预与节次测量
              </h2>
              <span className="text-body-2-medium text-text-secondary tabular-nums">
                {completedSessionCount} / {progress.sessions.length} 节
              </span>
            </div>

            <div className="space-y-3">
              {progress.sessions.map((session) => (
                <SessionCard
                  key={session.sessionNumber}
                  session={session}
                  showTheme={participant.group === "G1"}
                  onStart={handleStartStep}
                />
              ))}
            </div>
          </div>
        ) : null}

        <MilestoneCard
          title="后测"
          step={progress.postTest}
          actionLabel="开始后测"
          showLockReason={
            progress.sessions.length === 0 &&
            progress.baseline.status === "COMPLETED"
          }
          onStart={handleStartStep}
        />

        <MilestoneCard
          title="随访测量"
          step={progress.followUp}
          actionLabel="开始随访测量"
          showLockReason
          onStart={handleStartStep}
        />
      </div>

      <StepCompletionModal
        guide={completionGuide}
        onClose={() => setCompletedStepLabel(null)}
        onProceed={handleStartStep}
      />
    </StudyShell>
  );
}
