"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  RiArrowLeftLine,
  RiChatSmile3Line,
  RiCheckboxCircleFill,
  RiErrorWarningFill,
  RiExternalLinkLine,
  RiLock2Line,
  RiMoonClearLine,
} from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { AlertDialog } from "@/components/base/modal/modal";
import { Skeleton, SkeletonText } from "@/components/base/skeleton/skeleton";
import { toast } from "@/components/base/toast/toast";
import { GroupBadge } from "@/components/study/group-badge";
import { Group1InterventionView } from "@/components/study/group1-intervention-view";
import { StudyShell } from "@/components/study/study-shell";
import {
  formatMmSs,
  type InterventionEnterResponse,
  type ParticipantIdentity,
} from "@/components/study/types";
import {
  GROUP3_INSTRUCTION,
  getSessionTheme,
} from "@/domain/scales";
import { cx } from "@/utils/cx";

const RING_RADIUS = 88;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function getGroup3InstructionText(minWaitSeconds: number): string {
  if (minWaitSeconds === 0) {
    return "当前为测试模式（免等待），可直接点击『我已完成本次干预』";
  }
  if (minWaitSeconds === 1200) {
    return GROUP3_INSTRUCTION;
  }
  if (minWaitSeconds % 60 === 0) {
    return `请安静休息约 ${minWaitSeconds / 60} 分钟，到时点击『我已完成本次干预』`;
  }
  return `请安静休息约 ${formatMmSs(minWaitSeconds)}，到时点击『我已完成本次干预』`;
}

export interface InterventionPanelProps {
  sessionNumberParam: string;
  initialParticipant?: ParticipantIdentity | null;
}

export function InterventionPanel({
  sessionNumberParam,
  initialParticipant = null,
}: InterventionPanelProps) {
  const router = useRouter();
  const sessionNumber = useMemo(() => {
    if (!/^\d+$/.test(sessionNumberParam)) return null;
    const n = Number(sessionNumberParam);
    return Number.isInteger(n) && n >= 1 && n <= 8 ? n : null;
  }, [sessionNumberParam]);

  const [participant, setParticipant] = useState<ParticipantIdentity | null>(
    initialParticipant,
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

  // Single API call: POST /api/study/intervention/enter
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
        const enterRes = await fetch("/api/study/intervention/enter", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({ sessionNumber }),
        });

        if (!active) return;
        if (enterRes.status === 401) {
          router.replace("/");
          return;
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

        const resolved = enterData as InterventionEnterResponse;
        if (resolved.participant) {
          setParticipant(resolved.participant);
        }
        setRecord(resolved);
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
    if (!record || record.group !== "G3") return;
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

  const minWaitSeconds = Math.max(0, record?.group3MinWaitSeconds ?? 0);
  const remainingMinWait = Math.max(0, minWaitSeconds - elapsedSeconds);
  const waitRatio =
    minWaitSeconds > 0 ? Math.min(1, elapsedSeconds / minWaitSeconds) : 1;
  const ringDashOffset = RING_CIRCUMFERENCE * (1 - waitRatio);

  const canComplete = useMemo(() => {
    if (!record) return false;
    if (record.group === "G3") {
      return remainingMinWait === 0;
    }
    return Boolean(record.externalClickedAt);
  }, [record, remainingMinWait]);

  const handleOpenExternal = async () => {
    if (
      !record ||
      !record.externalUrl ||
      clickingExternal ||
      sessionNumber === null
    ) {
      return;
    }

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
    router.push(
      `/questionnaire/session-post?session=${sessionNumber}&fromIntervention=1`,
    );
    router.refresh();
  };

  if (loading) {
    return (
      <StudyShell
        participant={participant}
        backHref="/progress"
        maxWidthClassName="max-w-5xl"
      >
        <div className="space-y-5">
          <div className="rounded-2xl border border-separator-border bg-background-primary-default p-8">
            <Skeleton className="h-8 w-56" />
            <SkeletonText lines={3} className="mt-4" />
            <Skeleton className="mt-6 h-11 w-64 rounded-xl" />
          </div>
        </div>
      </StudyShell>
    );
  }

  if (blockedError || !record || sessionNumber === null) {
    return (
      <StudyShell
        participant={participant}
        backHref="/progress"
        maxWidthClassName="max-w-5xl"
      >
        <div className="mx-auto max-w-xl rounded-2xl border border-separator-border bg-background-primary-default p-8 text-center shadow-xs sm:p-10">
          <span className="mx-auto mb-5 flex size-14 items-center justify-center rounded-full bg-status-rose-background text-status-rose-text">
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
              className="h-10 rounded-xl px-5"
            >
              返回进度页
            </Button>
          </div>
        </div>
      </StudyShell>
    );
  }

  const theme = getSessionTheme(sessionNumber);
  const stepOneDone = Boolean(record.externalClickedAt);
  const isGroup1 = record.group === "G1";
  const isGroup2 = record.group === "G2";
  const isGroup3 = record.group === "G3";

  return (
    <StudyShell
      participant={participant}
      backHref="/progress"
      maxWidthClassName="max-w-5xl"
    >
      <div className="space-y-6">
        {/* Session Header */}
        <section className="rounded-2xl border border-separator-border bg-background-primary-default p-6 shadow-xs sm:p-8">
          <div className="flex flex-wrap items-center gap-2.5">
            <GroupBadge group={record.group} />
          </div>
          <h1 className="mt-3 text-title-1-semibold tracking-tight text-text-primary">
            {isGroup1 ? `第 ${sessionNumber} 节 · ${theme}` : `第 ${sessionNumber} 节干预`}
          </h1>
          <p className="mt-1.5 text-body-regular text-text-secondary">
            {isGroup1
              ? "请先阅读下方本节主题指导语与操作要点，再点击「开始本节干预」前往绘画系统。"
              : "完成后请立即返回本页确认完成，紧接着完成本节节后测量。"}
          </p>
        </section>

        {/* G1: Dedicated Remote Intervention Flow (Guide -> Account -> Notes -> Start -> Complete) */}
        {isGroup1 ? (
          <Group1InterventionView
            sessionNumber={sessionNumber}
            theraissistAccount={record.theraissistAccount ?? null}
            externalUrl={record.externalUrl}
            stepOneDone={stepOneDone}
            clickingExternal={clickingExternal}
            canComplete={canComplete}
            onOpenExternal={() => void handleOpenExternal()}
            onRequestComplete={() => setConfirmOpen(true)}
          />
        ) : null}

        {/* G2: 2-Step Qingxin Flow (No drawing theme, no G1 account/notes) */}
        {isGroup2 ? (
          <div className="space-y-5">
            {/* Editorial Instruction Card */}
            <section className="rounded-2xl border border-separator-border bg-background-primary-default p-6 shadow-xs sm:p-8">
              <div className="mb-4 flex items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-separator-border bg-background-secondary-default text-foreground-icon-primary">
                  <RiChatSmile3Line className="size-5" aria-hidden />
                </span>
                <h2 className="text-title-3-semibold text-text-primary">
                  倾心对话平台指引
                </h2>
              </div>

              <div className="rounded-xl border border-separator-border bg-background-secondary-default/70 p-5 sm:p-6">
                <p className="text-body-regular leading-relaxed text-text-primary">
                  请在新窗口中进入倾心对话平台，凭您的实验编号登录后完成本次对话，结束后返回本页确认完成。
                </p>
              </div>
            </section>

            {/* Two-Step Interactive Flow */}
            <div className="grid gap-4 md:grid-cols-2">
              {/* Step 1: Open Platform */}
              <section
                className={cx(
                  "flex flex-col justify-between gap-6 rounded-2xl border p-6 transition-colors sm:p-7",
                  stepOneDone
                    ? "border-separator-border bg-background-primary-default"
                    : "border-accent-border-strong bg-background-primary-default shadow-sm",
                )}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className={cx(
                        "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-caption-1-semibold",
                        stepOneDone
                          ? "bg-status-lime-background text-status-lime-text"
                          : "bg-accent-text text-accent-foreground",
                      )}
                    >
                      {stepOneDone ? (
                        <RiCheckboxCircleFill className="size-3.5" aria-hidden />
                      ) : null}
                      步骤 1
                    </span>
                    {stepOneDone ? (
                      <span className="text-body-2-medium text-status-lime-text">
                        已打开
                      </span>
                    ) : null}
                  </div>
                  <h3 className="text-title-3-semibold text-text-primary">
                    打开倾心对话平台
                  </h3>
                  <p className="text-body-regular text-text-secondary">
                    点击下方按钮在新窗口中完成本节干预任务。
                  </p>
                </div>

                <Button
                  variant={stepOneDone ? "secondary" : "primary"}
                  trailingIcon={RiExternalLinkLine}
                  disabled={!record.externalUrl || clickingExternal}
                  onClick={() => void handleOpenExternal()}
                  className="h-11 w-full rounded-xl text-body-semibold"
                >
                  {stepOneDone ? "重新打开倾心平台" : "打开倾心平台"}
                </Button>
              </section>

              {/* Step 2: Confirm Completion */}
              <section
                className={cx(
                  "flex flex-col justify-between gap-6 rounded-2xl border p-6 transition-colors sm:p-7",
                  stepOneDone
                    ? "border-accent-border-strong bg-background-primary-default shadow-sm"
                    : "border-separator-border bg-background-secondary-default/60",
                )}
              >
                <div className="space-y-3">
                  <span
                    className={cx(
                      "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-caption-1-semibold",
                      stepOneDone
                        ? "bg-accent-text text-accent-foreground"
                        : "bg-background-tertiary-default text-text-tertiary",
                    )}
                  >
                    步骤 2
                  </span>
                  <h3
                    className={cx(
                      "text-title-3-semibold",
                      stepOneDone ? "text-text-primary" : "text-text-secondary",
                    )}
                  >
                    返回确认完成
                  </h3>
                  <p className="text-body-regular text-text-secondary">
                    {stepOneDone
                      ? "干预结束后点击下方按钮，直接进入本节节后测量。"
                      : "请先完成步骤 1 打开外部平台后，此按钮将自动启用。"}
                  </p>
                </div>

                <Button
                  variant="primary"
                  disabled={!canComplete}
                  leadingIcon={RiCheckboxCircleFill}
                  onClick={() => setConfirmOpen(true)}
                  className="h-11 w-full rounded-xl text-body-semibold"
                >
                  我已完成本次干预
                </Button>
              </section>
            </div>
          </div>
        ) : null}

        {/* G3: Calm Circular SVG Progress Ring + 20:00 Countdown */}
        {isGroup3 ? (
          <section className="rounded-2xl border border-separator-border bg-background-primary-default p-6 shadow-xs sm:p-10">
            <div className="mx-auto flex max-w-xl flex-col items-center text-center">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-separator-border bg-background-secondary-default px-3.5 py-1 text-caption-1-semibold text-text-secondary">
                <RiMoonClearLine className="size-4 text-group-g3" aria-hidden />
                安静休息环节
              </div>

              <p className="mt-5 text-title-3-semibold leading-relaxed text-text-primary">
                {getGroup3InstructionText(minWaitSeconds)}
              </p>

              {/* Circular SVG Progress Ring */}
              <div className="relative my-8 flex size-56 items-center justify-center">
                <svg
                  viewBox="0 0 200 200"
                  className="size-full -rotate-90"
                  role="img"
                  aria-label={
                    minWaitSeconds > 0
                      ? `安静休息倒计时，剩余 ${formatMmSs(remainingMinWait)}`
                      : `测试模式免等待，已休息 ${formatMmSs(elapsedSeconds)}`
                  }
                >
                  <circle
                    cx="100"
                    cy="100"
                    r={RING_RADIUS}
                    fill="none"
                    strokeWidth="10"
                    className="stroke-background-tertiary-default"
                  />
                  <circle
                    cx="100"
                    cy="100"
                    r={RING_RADIUS}
                    fill="none"
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={RING_CIRCUMFERENCE}
                    strokeDashoffset={ringDashOffset}
                    className="stroke-accent-text transition-[stroke-dashoffset] duration-700 ease-out"
                  />
                </svg>

                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-caption-1-medium text-text-secondary">
                    {minWaitSeconds > 0 ? "剩余等待时间" : "测试模式 · 免等待"}
                  </span>
                  <span className="mt-1 text-display-3-semibold text-text-primary tabular-nums">
                    {minWaitSeconds > 0
                      ? formatMmSs(remainingMinWait)
                      : formatMmSs(elapsedSeconds)}
                  </span>
                  <span className="mt-1.5 text-body-2-medium text-text-tertiary tabular-nums">
                    {minWaitSeconds > 0
                      ? `已休息 ${formatMmSs(elapsedSeconds)}`
                      : "已休息时长"}
                  </span>
                </div>
              </div>

              {minWaitSeconds === 0 ? (
                <p className="mb-5 text-body-2-medium text-text-secondary">
                  当前配置最短等待为 0 秒（测试模式），可直接点击完成。
                </p>
              ) : remainingMinWait > 0 ? (
                <p className="mb-5 text-body-2-medium text-text-secondary tabular-nums">
                  还需安静休息 {formatMmSs(remainingMinWait)} 后即可点击完成。
                </p>
              ) : (
                <p className="mb-5 text-body-2-medium text-status-lime-text">
                  已达到规定安静休息时长，现在可以点击完成。
                </p>
              )}

              <Button
                variant="primary"
                disabled={!canComplete}
                leadingIcon={RiCheckboxCircleFill}
                onClick={() => setConfirmOpen(true)}
                className="h-11 w-full max-w-sm rounded-xl text-body-semibold"
              >
                我已完成本次干预
              </Button>
            </div>
          </section>
        ) : null}

        {completeError ? (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-border-error-default bg-status-rose-background p-4"
          >
            <RiErrorWarningFill
              className="mt-0.5 size-5 shrink-0 text-status-rose-text"
              aria-hidden
            />
            <p className="text-body-medium text-status-rose-text">
              {completeError}
            </p>
          </div>
        ) : null}
      </div>

      <AlertDialog
        isOpen={confirmOpen}
        onOpenChange={setConfirmOpen}
        variant="default"
        icon={RiCheckboxCircleFill}
        title="确认已完成本次干预？"
        description={
          isGroup1
            ? "请确认您已在绘画系统中保存满意的生成图并点击「结束对话」。确认后系统将立即进入本节节后测量，且不可撤销。"
            : isGroup2
              ? "请确认您已在倾心对话平台完成本次对话。确认后系统将立即进入本节节后测量，且不可撤销。"
              : "确认后系统将记录本次安静休息完成时间并立即进入本节节后测量，且不可撤销。"
        }
        cancelLabel="返回查看"
        confirmLabel="确认完成并进入节后测量"
        pendingLabel="正在记录…"
        onConfirm={handleConfirmComplete}
      />
    </StudyShell>
  );
}
