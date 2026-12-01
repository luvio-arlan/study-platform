"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  RiArrowLeftLine,
  RiCheckboxCircleFill,
  RiErrorWarningFill,
  RiExternalLinkLine,
  RiInformationFill,
  RiLock2Line,
  RiMoonClearLine,
  RiPaletteLine,
  RiTimeLine,
  RiChatSmile3Line,
} from "@remixicon/react";
import { Chip } from "@/components/base/badges/chip";
import { Button } from "@/components/base/buttons/button";
import { AlertDialog } from "@/components/base/modal/modal";
import { ProgressBar } from "@/components/base/progress/progress";
import { Skeleton, SkeletonText } from "@/components/base/skeleton/skeleton";
import { toast } from "@/components/base/toast/toast";
import { StudyShell } from "@/components/study/study-shell";
import {
  GROUP_CHIP_COLORS,
  GROUP_SHORT_NAMES,
  formatMmSs,
  type InterventionEnterResponse,
  type ParticipantIdentity,
} from "@/components/study/types";
import {
  GROUP1_INSTRUCTION,
  GROUP3_INSTRUCTION,
  getSessionTheme,
} from "@/domain/scales";

const REFERENCE_REST_SECONDS = 20 * 60;

export function InterventionPanel({
  sessionNumberParam,
}: {
  sessionNumberParam: string;
}) {
  const router = useRouter();
  const sessionNumber = useMemo(() => {
    if (!/^\d+$/.test(sessionNumberParam)) return null;
    const n = Number(sessionNumberParam);
    return Number.isInteger(n) && n >= 1 && n <= 8 ? n : null;
  }, [sessionNumberParam]);

  const [participant, setParticipant] = useState<ParticipantIdentity | null>(
    null,
  );
  const [record, setRecord] = useState<InterventionEnterResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [blockedError, setBlockedError] = useState<{
    status: number;
    message: string;
  } | null>(null);
  const [clickingExternal, setClickingExternal] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [completeError, setCompleteError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    let active = true;

    async function init() {
      if (sessionNumber === null) {
        if (!active) return;
        setBlockedError({
          status: 400,
          message: "无效的节次编号，请返回进度页重新进入。",
        });
        setLoading(false);
        return;
      }

      try {
        const [meRes, enterRes] = await Promise.all([
          fetch("/api/auth/me", { method: "GET", cache: "no-store" }),
          fetch("/api/study/intervention/enter", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            cache: "no-store",
            body: JSON.stringify({ sessionNumber }),
          }),
        ]);

        if (!active) return;
        if (enterRes.status === 401 || meRes.status === 401) {
          router.replace("/");
          return;
        }

        const meData = (await meRes.json().catch(() => ({}))) as {
          participant?: ParticipantIdentity | null;
        };
        if (!active) return;
        if (meData.participant) {
          setParticipant(meData.participant);
        }

        const enterData = (await enterRes.json().catch(() => ({}))) as
          | InterventionEnterResponse
          | { error?: string };

        if (!active) return;
        if (!enterRes.ok) {
          setBlockedError({
            status: enterRes.status,
            message:
              ("error" in enterData && enterData.error) ||
              "当前节次干预尚未解锁或已完成，无法进入。",
          });
          setLoading(false);
          return;
        }

        setRecord(enterData as InterventionEnterResponse);
        setNowMs(Date.now());
        setLoading(false);
      } catch {
        if (!active) return;
        setBlockedError({
          status: 0,
          message: "网络连接异常，无法进入干预环节，请检查网络后重试。",
        });
        setLoading(false);
      }
    }

    void init();
    return () => {
      active = false;
    };
  }, [router, sessionNumber]);

  useEffect(() => {
    if (!record) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [record]);

  const elapsedSeconds = useMemo(() => {
    if (!record?.enteredAt) return 0;
    const enteredMs = new Date(record.enteredAt).getTime();
    if (Number.isNaN(enteredMs)) return 0;
    return Math.max(0, Math.floor((nowMs - enteredMs) / 1000));
  }, [record, nowMs]);

  const minWaitSeconds = record?.group3MinWaitSeconds ?? 0;
  const remainingMinWait = Math.max(0, minWaitSeconds - elapsedSeconds);
  const referenceRemaining = Math.max(
    0,
    REFERENCE_REST_SECONDS - elapsedSeconds,
  );
  const referenceProgress = Math.min(
    100,
    Math.round((elapsedSeconds / REFERENCE_REST_SECONDS) * 100),
  );

  const canComplete = useMemo(() => {
    if (!record) return false;
    if (record.group === "G3") {
      return remainingMinWait === 0;
    }
    return Boolean(record.externalClickedAt);
  }, [record, remainingMinWait]);

  const handleOpenExternal = async () => {
    if (!record || !record.externalUrl || clickingExternal || sessionNumber === null) {
      return;
    }

    // Open in a new tab synchronously within click handler to avoid popup blockers.
    window.open(record.externalUrl, "_blank", "noopener,noreferrer");

    setClickingExternal(true);
    setCompleteError(null);
    try {
      const res = await fetch("/api/study/intervention/click-external", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ sessionNumber }),
      });

      if (res.status === 401) {
        router.replace("/");
        return;
      }

      const payload = (await res.json().catch(() => ({}))) as {
        externalClickedAt?: string;
        error?: string;
      };

      if (res.ok) {
        setRecord((prev) =>
          prev
            ? {
                ...prev,
                externalClickedAt:
                  payload.externalClickedAt ?? new Date().toISOString(),
              }
            : prev,
        );
      } else {
        toast.error("未能记录打开状态", {
          description: payload.error || "请重试点击按钮以记录访问时间。",
        });
      }
    } catch {
      toast.error("网络连接异常", {
        description: "未能同步外部链接打开记录，请稍后重试。",
      });
    } finally {
      setClickingExternal(false);
    }
  };

  const handleConfirmComplete = async () => {
    if (!record || sessionNumber === null) return;
    setCompleteError(null);

    const res = await fetch("/api/study/intervention/complete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify({ sessionNumber }),
    });

    if (res.status === 401) {
      router.replace("/");
      return;
    }

    const payload = (await res.json().catch(() => ({}))) as {
      error?: string;
    };

    if (!res.ok) {
      const msg = payload.error || "提交完成状态失败，请稍后重试。";
      setCompleteError(msg);
      toast.error("无法完成干预环节", { description: msg });
      throw new Error(msg);
    }

    toast.success("干预环节已完成", {
      description: "正在为您跳转至本节节后测量问卷。",
    });
    router.push(`/questionnaire/session-post?session=${sessionNumber}`);
    router.refresh();
  };

  if (loading) {
    return (
      <StudyShell participant={participant} backHref="/progress">
        <div className="space-y-6">
          <div className="rounded-3xl border border-separator-border bg-background-primary-default p-8">
            <Skeleton className="h-7 w-56" />
            <SkeletonText lines={3} className="mt-4" />
            <Skeleton className="mt-6 h-12 w-64 rounded-2xl" />
          </div>
        </div>
      </StudyShell>
    );
  }

  if (blockedError || !record || sessionNumber === null) {
    return (
      <StudyShell participant={participant} backHref="/progress">
        <div className="mx-auto max-w-xl rounded-3xl border border-separator-border bg-background-primary-default p-8 text-center shadow-xs sm:p-10">
          <span className="mx-auto mb-5 flex size-14 items-center justify-center rounded-full bg-notification-error-background text-notification-error-foreground">
            {blockedError?.status === 403 ? (
              <RiLock2Line className="size-7" aria-hidden />
            ) : (
              <RiErrorWarningFill className="size-7" aria-hidden />
            )}
          </span>
          <h1 className="text-title-2-semibold text-text-primary">
            {blockedError?.status === 403
              ? "本节干预暂未解锁"
              : "无法进入干预页面"}
          </h1>
          <p className="mt-2.5 text-body-regular leading-relaxed text-text-secondary">
            {blockedError?.message || "请先返回进度页完成前序测量步骤。"}
          </p>
          <div className="mt-7 flex justify-center">
            <Button
              variant="primary"
              leadingIcon={RiArrowLeftLine}
              onClick={() => router.push("/progress")}
              className="h-11 rounded-2xl px-6"
            >
              返回进度页
            </Button>
          </div>
        </div>
      </StudyShell>
    );
  }

  const theme = getSessionTheme(sessionNumber);

  return (
    <StudyShell participant={participant} backHref="/progress">
      <div className="space-y-6">
        {/* Session Header */}
        <section className="rounded-3xl border border-separator-border bg-background-primary-default p-6 shadow-xs sm:p-8">
          <div className="flex flex-wrap items-center gap-2">
            <Chip variant="subtle" color={GROUP_CHIP_COLORS[record.group]}>
              {GROUP_SHORT_NAMES[record.group]}
            </Chip>
            <Chip variant="caption" color="soft" className="gap-1 px-2">
              <RiTimeLine className="size-3.5" aria-hidden />
              进入时间：{record.enteredAtShanghai}
            </Chip>
          </div>
          <h1 className="mt-3 text-title-1-semibold text-text-primary">
            第 {sessionNumber} 节干预 · {theme}
          </h1>
          <p className="mt-2 text-body-regular text-text-secondary">
            请按照以下指引完成本节干预环节。完成后请立即点击页面下方的「我已完成本次干预」，紧接着完成节后测量。
          </p>
        </section>

        {/* Group-specific Content Card */}
        {record.group === "G1" ? (
          <section className="rounded-3xl border border-separator-border bg-background-primary-default p-6 shadow-xs sm:p-8">
            <div className="mb-5 flex items-center gap-3">
              <span className="flex size-11 items-center justify-center rounded-2xl bg-status-blue-background text-status-blue-text">
                <RiPaletteLine className="size-5.5" aria-hidden />
              </span>
              <div>
                <h2 className="text-title-2-semibold text-text-primary">
                  TherAIssist 绘画与对话干预
                </h2>
                <p className="text-caption-1-regular text-text-secondary">
                  本次主题：{theme}
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-accent-300 bg-background-secondary-default p-5">
              <div className="flex items-start gap-3">
                <RiInformationFill
                  className="mt-0.5 size-5 shrink-0 text-status-blue-text"
                  aria-hidden
                />
                <div className="space-y-1.5">
                  <p className="text-body-semibold text-text-primary">
                    操作指引（请仔细阅读）
                  </p>
                  <p className="text-headline-regular leading-relaxed text-text-primary">
                    {GROUP1_INSTRUCTION}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Button
                variant="primary"
                trailingIcon={RiExternalLinkLine}
                disabled={!record.externalUrl || clickingExternal}
                onClick={() => void handleOpenExternal()}
                className="h-13 rounded-2xl px-7 text-headline-medium"
              >
                打开 TherAIssist（新窗口）
              </Button>
              {record.externalClickedAt ? (
                <Chip variant="subtle" color="lime" className="gap-1.5 px-3 py-2">
                  <RiCheckboxCircleFill className="size-4" aria-hidden />
                  已记录打开链接，完成后请点击下方按钮
                </Chip>
              ) : (
                <span className="text-body-regular text-text-secondary">
                  请先点击打开外部平台窗口，完成后再返回本页确认完成。
                </span>
              )}
            </div>
          </section>
        ) : null}

        {record.group === "G2" ? (
          <section className="rounded-3xl border border-separator-border bg-background-primary-default p-6 shadow-xs sm:p-8">
            <div className="mb-5 flex items-center gap-3">
              <span className="flex size-11 items-center justify-center rounded-2xl bg-status-purple-background text-status-purple-text">
                <RiChatSmile3Line className="size-5.5" aria-hidden />
              </span>
              <div>
                <h2 className="text-title-2-semibold text-text-primary">
                  倾心对话平台干预
                </h2>
                <p className="text-caption-1-regular text-text-secondary">
                  本次主题：{theme}
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-separator-border bg-background-secondary-default p-5">
              <div className="flex items-start gap-3">
                <RiInformationFill
                  className="mt-0.5 size-5 shrink-0 text-status-purple-text"
                  aria-hidden
                />
                <div className="space-y-1.5">
                  <p className="text-body-semibold text-text-primary">
                    操作指引
                  </p>
                  <p className="text-headline-regular leading-relaxed text-text-primary">
                    请点击下方按钮在新窗口中登录倾心对话平台，围绕本次主题「{theme}」按主试指导完成本次对话。对话结束后，请回到本页面点击下方「我已完成本次干预」并继续填写节后问卷。
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Button
                variant="primary"
                trailingIcon={RiExternalLinkLine}
                disabled={!record.externalUrl || clickingExternal}
                onClick={() => void handleOpenExternal()}
                className="h-13 rounded-2xl px-7 text-headline-medium"
              >
                打开倾心对话平台（新窗口）
              </Button>
              {record.externalClickedAt ? (
                <Chip variant="subtle" color="lime" className="gap-1.5 px-3 py-2">
                  <RiCheckboxCircleFill className="size-4" aria-hidden />
                  已记录打开链接，完成后请点击下方按钮
                </Chip>
              ) : (
                <span className="text-body-regular text-text-secondary">
                  请先点击打开倾心对话平台，完成对话后再返回本页确认。
                </span>
              )}
            </div>
          </section>
        ) : null}

        {record.group === "G3" ? (
          <section className="rounded-3xl border border-separator-border bg-background-primary-default p-6 shadow-xs sm:p-8">
            <div className="mb-5 flex items-center gap-3">
              <span className="flex size-11 items-center justify-center rounded-2xl bg-status-cyan-background text-status-cyan-text">
                <RiMoonClearLine className="size-5.5" aria-hidden />
              </span>
              <div>
                <h2 className="text-title-2-semibold text-text-primary">
                  安静休息等待环节
                </h2>
                <p className="text-caption-1-regular text-text-secondary">
                  无需跳转外部平台 · 请保持本页面开启
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-separator-border bg-background-secondary-default p-5">
              <p className="text-headline-medium leading-relaxed text-text-primary">
                {GROUP3_INSTRUCTION}
              </p>
              <p className="mt-2 text-body-regular text-text-secondary">
                在休息期间请尽量减少刷手机或处理紧张事务，放松身心、自然呼吸。时间到达后点击下方按钮进入节后测量。
              </p>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-separator-border bg-background-secondary-default p-5 text-center">
                <p className="text-caption-1-medium text-text-secondary">
                  20 分钟参考倒计时
                </p>
                <p className="mt-2 text-display-3-semibold text-text-primary tabular-nums">
                  {formatMmSs(referenceRemaining)}
                </p>
                <p className="mt-1 text-caption-1-regular text-text-tertiary">
                  {referenceRemaining === 0
                    ? "已满 20 分钟参考休息时长"
                    : "参考休息时长为 20:00"}
                </p>
              </div>

              <div className="rounded-2xl border border-separator-border bg-background-secondary-default p-5 text-center">
                <p className="text-caption-1-medium text-text-secondary">
                  已安静休息时长
                </p>
                <p className="mt-2 text-display-3-semibold text-text-primary tabular-nums">
                  {formatMmSs(elapsedSeconds)}
                </p>
                <p className="mt-1 text-caption-1-regular text-text-tertiary">
                  {minWaitSeconds > 0
                    ? remainingMinWait > 0
                      ? `最短等待要求还剩 ${formatMmSs(remainingMinWait)}`
                      : "已满足最短等待时长要求"
                    : "当前未设置强制等待下限"}
                </p>
              </div>
            </div>

            <div className="mt-5">
              <ProgressBar
                label="20 分钟参考进度"
                value={referenceProgress}
                valueLabel={`${referenceProgress}%`}
                size="md"
              />
            </div>
          </section>
        ) : null}

        {/* Error banner if any */}
        {completeError ? (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-border-error-default bg-background-tertiary-error p-4"
          >
            <RiErrorWarningFill
              className="mt-0.5 size-5 shrink-0 text-text-error-primary"
              aria-hidden
            />
            <p className="text-body-medium text-text-error-primary">
              {completeError}
            </p>
          </div>
        ) : null}

        {/* Completion Action Card */}
        <section className="rounded-3xl border border-separator-border bg-background-primary-default p-6 shadow-xs sm:p-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="text-headline-medium text-text-primary">
                确认完成本次干预
              </p>
              <p className="text-body-regular text-text-secondary">
                {canComplete
                  ? "点击确认后将记录本次干预完成时间，并直接进入本节节后测量问卷。"
                  : record.group === "G3"
                    ? `请继续安静休息，还需等待 ${formatMmSs(remainingMinWait)} 后按钮将自动启用。`
                    : "请先点击上方按钮在新窗口打开干预平台，完成后再点击此按钮。"}
              </p>
            </div>

            <Button
              variant="primary"
              disabled={!canComplete}
              leadingIcon={RiCheckboxCircleFill}
              onClick={() => setConfirmOpen(true)}
              className="h-12 w-full shrink-0 rounded-2xl px-6 text-headline-medium sm:w-auto"
            >
              我已完成本次干预
            </Button>
          </div>
        </section>
      </div>

      <AlertDialog
        isOpen={confirmOpen}
        onOpenChange={setConfirmOpen}
        variant="default"
        icon={RiCheckboxCircleFill}
        title="确认已完成本次干预？"
        description={
          record.group === "G1"
            ? "请确认您已在 TherAIssist 中保存作品并退出登录。确认后系统将记录完成时间并立即进入本节节后测量，且不可撤销。"
            : record.group === "G2"
              ? "请确认您已在倾心对话平台完成本次对话。确认后系统将记录完成时间并立即进入本节节后测量，且不可撤销。"
              : "确认后系统将记录本次安静休息完成时间，并立即进入本节节后测量，且不可撤销。"
        }
        cancelLabel="暂不提交，返回查看"
        confirmLabel="确认完成并进入节后测量"
        pendingLabel="正在记录…"
        onConfirm={handleConfirmComplete}
      />
    </StudyShell>
  );
}
