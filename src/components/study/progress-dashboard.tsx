"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  RiArrowRightLine,
  RiCalendarScheduleLine,
  RiCheckboxCircleFill,
  RiErrorWarningFill,
  RiFileList3Line,
  RiLock2Line,
  RiRefreshLine,
  RiSparkling2Line,
  RiTimeLine,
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
  OVERALL_STATUS_META,
  stepToHref,
  type StudyProgressResponse,
} from "@/components/study/types";
import type {
  SessionProgressSummary,
  StepState,
} from "@/domain/state-machine";
import { cx } from "@/utils/cx";

function StepStatusChip({ status }: { status: StepState["status"] }) {
  if (status === "COMPLETED") {
    return (
      <Chip variant="caption" color="lime" className="gap-1 px-2">
        <RiCheckboxCircleFill className="size-3.5" aria-hidden />
        已完成
      </Chip>
    );
  }
  if (status === "AVAILABLE") {
    return (
      <Chip variant="caption" color="blue" className="gap-1 px-2">
        <RiSparkling2Line className="size-3.5" aria-hidden />
        当前步骤
      </Chip>
    );
  }
  return (
    <Chip variant="caption" color="neutral" className="gap-1 px-2">
      <RiLock2Line className="size-3.5" aria-hidden />
      未解锁
    </Chip>
  );
}

function MilestoneCard({
  title,
  subtitle,
  itemCountLabel,
  step,
  actionLabel,
  onStart,
}: {
  title: string;
  subtitle: string;
  itemCountLabel: string;
  step: StepState;
  actionLabel: string;
  onStart: (step: StepState) => void;
}) {
  const isAvailable = step.status === "AVAILABLE";
  const isCompleted = step.status === "COMPLETED";
  const isLocked = step.status === "LOCKED";

  return (
    <section
      className={cx(
        "rounded-3xl border p-6 transition-colors sm:p-7",
        isAvailable
          ? "border-accent-500 bg-background-primary-default shadow-sm"
          : isCompleted
            ? "border-separator-border bg-background-primary-default"
            : "border-separator-border bg-background-secondary-default/70",
      )}
    >
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-4">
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

          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                className={cx(
                  "text-title-2-semibold",
                  isLocked ? "text-text-secondary" : "text-text-primary",
                )}
              >
                {title}
              </h2>
              <StepStatusChip status={step.status} />
              <Chip variant="caption" color="soft">
                {itemCountLabel}
              </Chip>
            </div>

            <p className="text-body-regular text-text-secondary">{subtitle}</p>

            {isCompleted && step.completedAtShanghai ? (
              <p className="inline-flex items-center gap-1.5 text-caption-1-medium text-status-lime-text tabular-nums">
                <RiTimeLine className="size-3.5 shrink-0" aria-hidden />
                提交时间（北京时间）：{step.completedAtShanghai}
              </p>
            ) : null}

            {isLocked && step.lockReason ? (
              <p className="inline-flex items-center gap-1.5 text-caption-1-medium text-text-secondary">
                <RiCalendarScheduleLine
                  className="size-3.5 shrink-0 text-text-tertiary"
                  aria-hidden
                />
                {step.lockReason}
              </p>
            ) : null}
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
            <span className="inline-flex h-10 items-center gap-1.5 rounded-2xl border border-separator-border bg-background-secondary-default px-4 text-body-medium text-status-lime-text">
              <RiCheckboxCircleFill className="size-4" aria-hidden />
              已提交存档
            </span>
          ) : (
            <span className="inline-flex h-10 items-center gap-1.5 rounded-2xl border border-separator-border bg-background-tertiary-default px-4 text-body-medium text-text-tertiary">
              <RiLock2Line className="size-4" aria-hidden />
              暂未开放
            </span>
          )}
        </div>
      </div>
    </section>
  );
}

function SubStepRow({
  indexLabel,
  title,
  detail,
  step,
  actionLabel,
  onStart,
}: {
  indexLabel: string;
  title: string;
  detail: string;
  step: StepState;
  actionLabel: string;
  onStart: (step: StepState) => void;
}) {
  const isAvailable = step.status === "AVAILABLE";
  const isCompleted = step.status === "COMPLETED";
  const isLocked = step.status === "LOCKED";

  return (
    <div
      className={cx(
        "flex flex-col gap-3 rounded-2xl border p-4 transition-colors sm:flex-row sm:items-center sm:justify-between",
        isAvailable
          ? "border-accent-500 bg-background-primary-default shadow-xs"
          : isCompleted
            ? "border-separator-border bg-background-secondary-default/45"
            : "border-separator-border bg-background-secondary-default/75",
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        <span
          className={cx(
            "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full text-caption-1-semibold tabular-nums",
            isCompleted
              ? "bg-status-lime-background text-status-lime-text"
              : isAvailable
                ? "bg-accent-600 text-text-white"
                : "bg-background-tertiary-default text-text-tertiary",
          )}
        >
          {isCompleted ? (
            <RiCheckboxCircleFill className="size-4" aria-hidden />
          ) : (
            indexLabel
          )}
        </span>

        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p
              className={cx(
                "text-headline-medium",
                isLocked ? "text-text-secondary" : "text-text-primary",
              )}
            >
              {title}
            </p>
            <StepStatusChip status={step.status} />
          </div>
          <p className="text-caption-1-regular text-text-secondary">{detail}</p>
          {isCompleted && step.completedAtShanghai ? (
            <p className="inline-flex items-center gap-1 text-caption-1-medium text-status-lime-text tabular-nums">
              <RiTimeLine className="size-3.5 shrink-0" aria-hidden />
              完成时间：{step.completedAtShanghai}
            </p>
          ) : null}
        </div>
      </div>

      <div className="shrink-0">
        {isAvailable ? (
          <Button
            variant="primary"
            trailingIcon={RiArrowRightLine}
            onClick={() => onStart(step)}
            className="h-10 w-full rounded-xl px-4 text-body-semibold sm:w-auto"
          >
            {actionLabel}
          </Button>
        ) : isCompleted ? (
          <span className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-status-lime-background px-3 text-caption-1-semibold text-status-lime-text">
            <RiCheckboxCircleFill className="size-3.5" aria-hidden />
            已完成
          </span>
        ) : (
          <span className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-background-tertiary-default px-3 text-caption-1-medium text-text-tertiary">
            <RiLock2Line className="size-3.5" aria-hidden />
            按序解锁
          </span>
        )}
      </div>
    </div>
  );
}

function SessionCard({
  session,
  orderIndex,
  onStart,
}: {
  session: SessionProgressSummary;
  orderIndex: number;
  onStart: (step: StepState) => void;
}) {
  const hasAvailable =
    session.pre.status === "AVAILABLE" ||
    session.intervention.status === "AVAILABLE" ||
    session.post.status === "AVAILABLE";
  const allLocked =
    session.pre.status === "LOCKED" &&
    session.intervention.status === "LOCKED" &&
    session.post.status === "LOCKED";

  return (
    <section
      className={cx(
        "rounded-3xl border p-6 transition-colors sm:p-7",
        hasAvailable
          ? "border-accent-500 bg-background-primary-default shadow-sm"
          : session.isCompleted
            ? "border-separator-border bg-background-primary-default"
            : "border-separator-border bg-background-secondary-default/65",
      )}
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Chip variant="caption" color="soft">
              配置序位 {orderIndex + 1}
            </Chip>
            <h3
              className={cx(
                "text-title-2-semibold",
                allLocked ? "text-text-secondary" : "text-text-primary",
              )}
            >
              第 {session.sessionNumber} 节 · {session.theme}
            </h3>
          </div>
          <p className="text-caption-1-regular text-text-secondary">
            本节包含「节前测量 → 干预环节 → 节后测量」三个连贯步骤，请连续完成。
          </p>
        </div>

        {session.isCompleted ? (
          <Chip variant="subtle" color="lime" className="gap-1.5 px-3">
            <RiCheckboxCircleFill className="size-4" aria-hidden />
            本节全部完成
          </Chip>
        ) : hasAvailable ? (
          <Chip variant="subtle" color="blue" className="gap-1.5 px-3">
            <RiSparkling2Line className="size-4" aria-hidden />
            进行中
          </Chip>
        ) : (
          <Chip variant="subtle" color="neutral" className="gap-1.5 px-3">
            <RiLock2Line className="size-4" aria-hidden />
            等待前序完成
          </Chip>
        )}
      </div>

      <div className="space-y-3">
        <SubStepRow
          indexLabel="1"
          title="节前测量"
          detail="此刻感受（PANAS-20）、压力与焦虑评分（VAS-2）、此刻自我清晰度（State SCC-4），共 26 题"
          step={session.pre}
          actionLabel="开始节前测量"
          onStart={onStart}
        />
        <SubStepRow
          indexLabel="2"
          title="干预环节"
          detail={`主题：${session.theme} · 按您所在组别指引完成本次干预任务`}
          step={session.intervention}
          actionLabel="进入干预环节"
          onStart={onStart}
        />
        <SubStepRow
          indexLabel="3"
          title="节后测量"
          detail="干预结束后请立即完成此刻状态测量（PANAS-20、VAS-2、State SCC-4），共 26 题"
          step={session.post}
          actionLabel="开始节后测量"
          onStart={onStart}
        />
      </div>
    </section>
  );
}

export function ProgressDashboard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [data, setData] = useState<StudyProgressResponse | null>(null);
  const [loading, setLoading] = useState(true);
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
      const payload = (await res.json().catch(() => ({}))) as StudyProgressResponse & {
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
  }, [fetchProgress, router]);

  useEffect(() => {
    const submitted = searchParams.get("submitted");
    if (submitted) {
      toast.success("问卷提交成功", {
        description: `${submitted}已记录并存档，下一步已自动为您解锁。`,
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
            <Skeleton className="h-7 w-56" />
            <SkeletonText lines={2} className="mt-4 max-w-xl" />
            <Skeleton className="mt-6 h-3 w-full rounded-full" />
          </div>
          <div className="rounded-3xl border border-separator-border bg-background-primary-default p-7">
            <Skeleton className="h-6 w-48" />
            <SkeletonText lines={2} className="mt-3" />
          </div>
          <div className="rounded-3xl border border-separator-border bg-background-primary-default p-7">
            <Skeleton className="h-6 w-56" />
            <div className="mt-4 space-y-3">
              <Skeleton className="h-18 w-full rounded-2xl" />
              <Skeleton className="h-18 w-full rounded-2xl" />
              <Skeleton className="h-18 w-full rounded-2xl" />
            </div>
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
              返回登录页
            </Button>
          </div>
        </div>
      </StudyShell>
    );
  }

  const { participant, progress } = data;
  const statusMeta = OVERALL_STATUS_META[progress.overallStatus];
  const corePercent =
    progress.totalCoreSteps > 0
      ? Math.round(
          (progress.completedCoreSteps / progress.totalCoreSteps) * 100,
        )
      : 0;

  return (
    <StudyShell participant={participant}>
      <div className="space-y-6">
        {/* Summary Hero Card */}
        <section className="rounded-3xl border border-separator-border bg-background-primary-default p-6 shadow-xs sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <Chip variant="subtle" color={statusMeta.color}>
                  {statusMeta.label}
                </Chip>
                <Chip
                  variant="subtle"
                  color={GROUP_CHIP_COLORS[participant.group]}
                >
                  {GROUP_SHORT_NAMES[participant.group]}
                </Chip>
                <Chip variant="subtle" color="soft">
                  {participant.batchName}（{participant.batchCode}）
                </Chip>
              </div>
              <h1 className="text-title-1-semibold text-text-primary">
                您好，{participant.code}
              </h1>
              <p className="text-body-regular text-text-secondary">
                {progress.nextStep
                  ? `当前待完成步骤：${progress.nextStep.label}`
                  : progress.overallStatus === "ALL_COMPLETED"
                    ? "您已完成本研究全部测量与随访任务，衷心感谢您的参与！"
                    : "您已完成全部主流程测量任务。随访测量将在规定时间后自动开放。"}
              </p>
            </div>

            {progress.nextStep ? (
              <Button
                variant="primary"
                trailingIcon={RiArrowRightLine}
                onClick={() => handleStartStep(progress.nextStep!)}
                className="h-12 shrink-0 rounded-2xl px-6 text-headline-medium"
              >
                继续当前步骤
              </Button>
            ) : null}
          </div>

          <div className="mt-6 rounded-2xl border border-separator-border bg-background-secondary-default p-4 sm:p-5">
            <ProgressBar
              label="主流程完成进度（基线 → 各节次 → 后测）"
              value={corePercent}
              valueLabel={`${progress.completedCoreSteps} / ${progress.totalCoreSteps} 步（${corePercent}%）`}
              size="lg"
              description={`本次批次共包含 ${progress.sessions.length} 个干预节次（第 ${progress.batchSessionOrder.join("、")} 节），所有步骤严格按顺序解锁。`}
            />
          </div>
        </section>

        {/* Step 1: Baseline */}
        <MilestoneCard
          title="基线测量"
          subtitle="包含关于自己的看法（SCC-12）、过去一个月的感受（PSS-10）、工作中的感受（UWES-9）。"
          itemCountLabel="共 31 题"
          step={progress.baseline}
          actionLabel="开始基线测量"
          onStart={handleStartStep}
        />

        {/* Step 2: Configured Sessions */}
        <div className="space-y-4">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-title-3-semibold text-text-primary">
              阶段干预与节前／节后测量
            </h2>
            <span className="text-caption-1-medium text-text-secondary tabular-nums">
              已完成 {progress.sessions.filter((s) => s.isCompleted).length} /{" "}
              {progress.sessions.length} 节
            </span>
          </div>

          {progress.sessions.map((session, idx) => (
            <SessionCard
              key={session.sessionNumber}
              session={session}
              orderIndex={idx}
              onStart={handleStartStep}
            />
          ))}
        </div>

        {/* Step 3: Post-test */}
        <MilestoneCard
          title="后测"
          subtitle="完成全部配置节次后解锁，包含 SCC-12、PSS-10 与 UWES-9 三部分量表。"
          itemCountLabel="共 31 题"
          step={progress.postTest}
          actionLabel="开始后测问卷"
          onStart={handleStartStep}
        />

        {/* Step 4: Follow-up */}
        <MilestoneCard
          title="随访测量"
          subtitle="研究后测结束并到达预定随访开放日期后自动解锁，包含 SCC-12、PSS-10 与 UWES-9 三部分量表。"
          itemCountLabel="共 31 题 · 预留节点"
          step={progress.followUp}
          actionLabel="开始随访测量"
          onStart={handleStartStep}
        />
      </div>
    </StudyShell>
  );
}
