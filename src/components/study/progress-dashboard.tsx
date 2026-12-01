"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  RiArrowDownSLine,
  RiArrowRightLine,
  RiArrowUpSLine,
  RiAwardLine,
  RiCalendarScheduleLine,
  RiCheckboxCircleFill,
  RiErrorWarningFill,
  RiFileList3Line,
  RiLock2Line,
  RiRefreshLine,
  RiSparkling2Line,
} from "@remixicon/react";
import { Chip } from "@/components/base/badges/chip";
import { Button } from "@/components/base/buttons/button";
import { ProgressBar } from "@/components/base/progress/progress";
import { Skeleton, SkeletonText } from "@/components/base/skeleton/skeleton";
import { toast } from "@/components/base/toast/toast";
import { StudyShell } from "@/components/study/study-shell";
import {
  GROUP_CHIP_COLORS,
  GROUP_SHORT_NAMES,
  stepToHref,
  type StudyProgressResponse,
} from "@/components/study/types";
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
        "rounded-3xl border px-6 py-5 transition-colors sm:px-7 sm:py-6",
        isAvailable
          ? "border-accent-500 bg-background-primary-default shadow-sm"
          : isCompleted
            ? "border-separator-border bg-background-primary-default"
            : "border-separator-border bg-background-secondary-default/70",
      )}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <div
            className={cx(
              "flex size-12 shrink-0 items-center justify-center rounded-2xl border",
              isCompleted
                ? "border-separator-border bg-status-lime-background text-status-lime-text"
                : isAvailable
                  ? "border-accent-500 bg-accent-600 text-text-white"
                  : "border-separator-border bg-background-tertiary-default text-text-tertiary",
            )}
          >
            {isCompleted ? (
              <RiCheckboxCircleFill className="size-6" aria-hidden />
            ) : isLocked ? (
              <RiLock2Line className="size-5" aria-hidden />
            ) : (
              <RiFileList3Line className="size-5" aria-hidden />
            )}
          </div>

          <div className="min-w-0 space-y-1">
            <h2
              className={cx(
                "text-title-2-semibold",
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
              <p className="text-body-medium text-status-lime-text">已完成</p>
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
              trailingIcon={RiArrowRightLine}
              onClick={() => onStart(step)}
              className="h-11 w-full rounded-2xl px-5 text-body-semibold sm:w-auto"
            >
              {actionLabel}
            </Button>
          ) : isCompleted ? (
            <span className="inline-flex h-10 items-center gap-1.5 rounded-2xl bg-status-lime-background px-4 text-body-medium text-status-lime-text">
              <RiCheckboxCircleFill className="size-4" aria-hidden />
              已完成
            </span>
          ) : (
            <span className="inline-flex h-10 items-center gap-1.5 rounded-2xl bg-background-tertiary-default px-4 text-body-medium text-text-tertiary">
              <RiLock2Line className="size-4" aria-hidden />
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
              "flex flex-col justify-between gap-4 rounded-2xl border p-4 transition-colors",
              isAvailable
                ? "border-accent-500 bg-background-primary-default shadow-xs"
                : isCompleted
                  ? "border-separator-border bg-background-secondary-default/55"
                  : "border-separator-border bg-background-secondary-default/40",
            )}
          >
            <div className="flex items-center gap-3">
              <span
                className={cx(
                  "flex size-8 shrink-0 items-center justify-center rounded-full text-body-semibold tabular-nums",
                  isCompleted
                    ? "bg-status-lime-background text-status-lime-text"
                    : isAvailable
                      ? "bg-accent-600 text-text-white"
                      : "bg-background-tertiary-default text-text-tertiary",
                )}
              >
                {isCompleted ? (
                  <RiCheckboxCircleFill className="size-4.5" aria-hidden />
                ) : (
                  index
                )}
              </span>
              <div className="min-w-0">
                <p
                  className={cx(
                    "text-headline-semibold",
                    step.status === "LOCKED"
                      ? "text-text-secondary"
                      : "text-text-primary",
                  )}
                >
                  {title}
                </p>
                <p
                  className={cx(
                    "text-body-2-medium",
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
                trailingIcon={RiArrowRightLine}
                onClick={() => onStart(step)}
                className="h-10 w-full rounded-xl text-body-semibold"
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
  onStart,
}: {
  session: SessionProgressSummary;
  onStart: (step: StepState) => void;
}) {
  const [expanded, setExpanded] = useState(false);

  const hasAvailable =
    session.pre.status === "AVAILABLE" ||
    session.intervention.status === "AVAILABLE" ||
    session.post.status === "AVAILABLE";

  // Active session: expanded and highlighted
  if (hasAvailable) {
    return (
      <section className="rounded-3xl border border-accent-500 bg-background-primary-default p-6 shadow-sm sm:p-7">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-title-2-semibold text-text-primary">
            第 {session.sessionNumber} 节 · {session.theme}
          </h3>
          <Chip variant="subtle" color="blue" className="gap-1.5 px-3">
            <RiSparkling2Line className="size-4" aria-hidden />
            进行中
          </Chip>
        </div>

        <SessionStepper session={session} onStart={onStart} />
      </section>
    );
  }

  // Completed session: sleek collapsed one-line summary row, expandable on click
  if (session.isCompleted) {
    return (
      <section className="overflow-hidden rounded-2xl border border-separator-border bg-background-primary-default transition-colors">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-start transition-colors hover:bg-background-secondary-default/60"
        >
          <div className="flex min-w-0 items-center gap-3">
            <RiCheckboxCircleFill
              className="size-5 shrink-0 text-status-lime-text"
              aria-hidden
            />
            <span className="truncate text-headline-medium text-text-primary">
              第 {session.sessionNumber} 节 · {session.theme}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <span className="text-body-medium text-status-lime-text">
              已完成
            </span>
            {expanded ? (
              <RiArrowUpSLine
                className="size-5 text-text-tertiary"
                aria-hidden
              />
            ) : (
              <RiArrowDownSLine
                className="size-5 text-text-tertiary"
                aria-hidden
              />
            )}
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

  // Locked session: quiet compact row
  return (
    <section className="flex items-center justify-between gap-4 rounded-2xl border border-separator-border bg-background-secondary-default/60 px-5 py-4">
      <div className="flex min-w-0 items-center gap-3">
        <RiLock2Line
          className="size-4.5 shrink-0 text-text-tertiary"
          aria-hidden
        />
        <span className="truncate text-headline-medium text-text-secondary">
          第 {session.sessionNumber} 节 · {session.theme}
        </span>
      </div>
      <span className="shrink-0 text-body-medium text-text-tertiary">
        未解锁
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
    const submitted = searchParams.get("submitted");
    if (submitted) {
      toast.success("问卷提交成功", {
        description: `${submitted}已保存，下一步已自动解锁。`,
      });
      router.replace("/progress");
    }
  }, [searchParams, router]);

  const handleStartStep = (step: StepState) => {
    router.push(stepToHref(step.type, step.sessionNumber));
  };

  if (loading) {
    return (
      <StudyShell showLogout={false}>
        <div className="space-y-6">
          <div className="rounded-3xl border border-separator-border bg-background-primary-default p-7">
            <Skeleton className="h-8 w-56" />
            <SkeletonText lines={2} className="mt-4 max-w-xl" />
            <Skeleton className="mt-6 h-3 w-full rounded-full" />
          </div>
          <div className="rounded-3xl border border-separator-border bg-background-primary-default p-7">
            <Skeleton className="h-6 w-48" />
            <SkeletonText lines={2} className="mt-3" />
          </div>
        </div>
      </StudyShell>
    );
  }

  if (error || !data) {
    return (
      <StudyShell showLogout={false}>
        <div className="rounded-3xl border border-border-error-default bg-background-primary-default p-8 text-center">
          <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-notification-error-background text-notification-error-foreground">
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

  return (
    <StudyShell participant={participant}>
      <div className="space-y-6">
        {/* Next Action Mission Spotlight Hero */}
        <section className="rounded-3xl border border-separator-border bg-background-primary-default p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <Chip
                  variant="subtle"
                  color={GROUP_CHIP_COLORS[participant.group]}
                >
                  {GROUP_SHORT_NAMES[participant.group]}
                </Chip>
              </div>
              <h1 className="text-title-1-semibold text-text-primary">
                您好，{participant.code}
              </h1>
              <p className="text-headline-regular text-text-secondary">
                {nextStep
                  ? `下一步：${nextStep.label}`
                  : isAllCompleted
                    ? "您已完成本研究全部测量与随访任务，衷心感谢您的参与！"
                    : "您已完成全部主流程任务，随访将在开放日期到达后自动解锁。"}
              </p>
            </div>

            {nextStep ? (
              <Button
                variant="primary"
                trailingIcon={RiArrowRightLine}
                onClick={() => handleStartStep(nextStep)}
                className="h-13 shrink-0 rounded-2xl px-6 text-headline-semibold"
              >
                {`开始${nextStep.label}`}
              </Button>
            ) : (
              <div className="inline-flex shrink-0 items-center gap-2.5 rounded-2xl bg-status-lime-background px-5 py-3 text-headline-semibold text-status-lime-text">
                <RiAwardLine className="size-5.5" aria-hidden />
                {isAllCompleted ? "全部完成" : isWaitingFollowUp ? "主流程已完成" : "已完成"}
              </div>
            )}
          </div>

          <div className="mt-6 rounded-2xl border border-separator-border bg-background-secondary-default px-5 py-4">
            <ProgressBar
              label="主流程进度"
              value={corePercent}
              valueLabel={`${progress.completedCoreSteps} / ${progress.totalCoreSteps}`}
              size="lg"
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
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1 pt-1">
            <h2 className="text-title-3-semibold text-text-primary">
              阶段干预与节次测量
            </h2>
            <span className="text-body-medium text-text-secondary tabular-nums">
              {completedSessionCount} / {progress.sessions.length} 节
            </span>
          </div>

          <div className="space-y-3">
            {progress.sessions.map((session) => (
              <SessionCard
                key={session.sessionNumber}
                session={session}
                onStart={handleStartStep}
              />
            ))}
          </div>
        </div>

        <MilestoneCard
          title="后测"
          step={progress.postTest}
          actionLabel="开始后测"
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
    </StudyShell>
  );
}
