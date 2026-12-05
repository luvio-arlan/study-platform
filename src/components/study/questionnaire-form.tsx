"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  RiArrowLeftLine,
  RiCheckboxCircleFill,
  RiErrorWarningFill,
  RiFocus3Line,
  RiLock2Line,
  RiSendPlane2Line,
} from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { ProgressBar } from "@/components/base/progress/progress";
import { Skeleton, SkeletonText } from "@/components/base/skeleton/skeleton";
import { SpinnerGlyph } from "@/components/base/spinner/spinner";
import { toast } from "@/components/base/toast/toast";
import {
  LikertSectionCard,
  VasSectionCard,
} from "@/components/study/questionnaire-sections";
import {
  isStepCompletedRemote,
  readDraft,
  type MissingSummaryItem,
} from "@/components/study/questionnaire-form-helpers";
import { StudyShell } from "@/components/study/study-shell";
import {
  isLongQuestionnaireType,
  routeSlugToQuestionnaireType,
  type ParticipantIdentity,
  type QuestionnaireOpenResponse,
} from "@/components/study/types";
import {
  LONG_QUESTIONNAIRE,
  SHORT_QUESTIONNAIRE,
  type QuestionnaireDefinition,
} from "@/domain/scales";
import { parseVasIntegerInput } from "@/domain/scoring";
import {
  getStepLabel,
  type QuestionnaireStepType,
} from "@/domain/state-machine";
import { cx } from "@/utils/cx";

interface QuestionnaireFormProps {
  stepSlug: string;
  initialParticipant?: ParticipantIdentity | null;
}

export function QuestionnaireForm({
  stepSlug,
  initialParticipant = null,
}: QuestionnaireFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const stepType: QuestionnaireStepType | null =
    routeSlugToQuestionnaireType(stepSlug);
  const rawSessionParam = searchParams.get("session");
  const fromIntervention = searchParams.get("fromIntervention") === "1";
  const sessionNumber = useMemo(() => {
    if (stepType !== "SESSION_PRE" && stepType !== "SESSION_POST") return null;
    if (!rawSessionParam || !/^\d+$/.test(rawSessionParam)) return null;
    const n = Number(rawSessionParam);
    return Number.isInteger(n) && n >= 1 && n <= 8 ? n : null;
  }, [stepType, rawSessionParam]);

  const definition: QuestionnaireDefinition | null = useMemo(() => {
    if (!stepType) return null;
    return isLongQuestionnaireType(stepType)
      ? LONG_QUESTIONNAIRE
      : SHORT_QUESTIONNAIRE;
  }, [stepType]);

  const [participant, setParticipant] = useState<ParticipantIdentity | null>(
    initialParticipant,
  );
  const [loading, setLoading] = useState(true);
  const [submissionId, setSubmissionId] = useState<string>();
  const [blockedError, setBlockedError] = useState<{
    status: number;
    message: string;
  } | null>(null);

  const [likertAnswers, setLikertAnswers] = useState<Record<string, number>>(
    {},
  );
  const [vasRawInputs, setVasRawInputs] = useState<Record<string, string>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [missingList, setMissingList] = useState<MissingSummaryItem[]>([]);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const restoredKeyRef = useRef<string | null>(null);

  const stepLabel = useMemo(() => {
    if (!stepType) return "未知问卷";
    return getStepLabel(stepType, sessionNumber, participant?.group);
  }, [stepType, sessionNumber, participant?.group]);

  const participantId = participant?.id ?? null;
  const draftKey =
    participantId && stepType
      ? `study-draft:${participantId}:${stepType}:${sessionNumber ?? "none"}`
      : null;

  const itemDisplayMap = useMemo(() => {
    const map = new Map<string, string>();
    if (!definition) return map;
    definition.sections.forEach((sec, secIdx) => {
      sec.items.forEach((item) => {
        map.set(item.id, `第${secIdx + 1}部分 第${item.index}题`);
      });
    });
    return map;
  }, [definition]);

  // Single API call: POST /api/study/questionnaire/open
  useEffect(() => {
    let active = true;

    async function init() {
      setLikertAnswers({});
      setVasRawInputs({});
      setFieldErrors({});
      setMissingList([]);
      setSubmitError(null);
      setBlockedError(null);
      setSubmissionId(undefined);
      restoredKeyRef.current = null;

      if (!stepType) {
        if (!active) return;
        setBlockedError({
          status: 400,
          message: "无效的问卷路径参数，请从进度页重新进入。",
        });
        setLoading(false);
        return;
      }
      if (
        (stepType === "SESSION_PRE" || stepType === "SESSION_POST") &&
        sessionNumber === null
      ) {
        if (!active) return;
        setBlockedError({
          status: 400,
          message: "缺少有效的节次参数，请从进度页点击当前节次进入。",
        });
        setLoading(false);
        return;
      }

      try {
        const openRes = await fetch("/api/study/questionnaire/open", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({
            type: stepType,
            ...(sessionNumber !== null ? { sessionNumber } : {}),
          }),
        });

        if (!active) return;
        if (openRes.status === 401) {
          router.replace("/");
          return;
        }

        const openData = (await openRes.json().catch(() => ({}))) as
          | QuestionnaireOpenResponse
          | { error?: string };

        if (!active) return;
        if (!openRes.ok) {
          setBlockedError({
            status: openRes.status,
            message:
              ("error" in openData && openData.error) ||
              "该问卷步骤当前未解锁或已完成，无法打开。",
          });
          setLoading(false);
          return;
        }

        const resolved = openData as QuestionnaireOpenResponse;
        setSubmissionId(resolved.submissionId);
        const resolvedParticipant = resolved.participant ?? initialParticipant;
        if (resolved.participant) {
          setParticipant(resolved.participant);
        }

        const key =
          resolvedParticipant?.id && stepType
            ? `study-draft:${resolvedParticipant.id}:${stepType}:${sessionNumber ?? "none"}`
            : null;
        if (key && restoredKeyRef.current !== key) {
          restoredKeyRef.current = key;
          const saved = readDraft(key);
          if (saved) {
            if (Object.keys(saved.likert).length > 0) {
              setLikertAnswers(saved.likert);
            }
            if (Object.keys(saved.vas).length > 0) {
              setVasRawInputs(saved.vas);
            }
          }
        }
        setLoading(false);
      } catch {
        if (!active) return;
        setBlockedError({
          status: 0,
          message: "网络连接异常，无法初始化问卷，请检查网络后重试。",
        });
        setLoading(false);
      }
    }

    void init();
    return () => {
      active = false;
    };
  }, [initialParticipant, router, stepType, sessionNumber]);

  // Persist draft on answer changes
  useEffect(() => {
    if (!draftKey || restoredKeyRef.current !== draftKey) return;
    const hasData =
      Object.keys(likertAnswers).length > 0 ||
      Object.keys(vasRawInputs).length > 0;
    try {
      if (hasData) {
        window.sessionStorage.setItem(
          draftKey,
          JSON.stringify({ likert: likertAnswers, vas: vasRawInputs }),
        );
      }
    } catch {
      // Ignore storage quota / private mode failures
    }
  }, [draftKey, likertAnswers, vasRawInputs]);

  const { answeredCount, firstUnansweredId, sectionStats } = useMemo(() => {
    if (!definition) {
      return {
        answeredCount: 0,
        firstUnansweredId: null as string | null,
        sectionStats: [] as Array<{
          id: string;
          answered: number;
          total: number;
        }>,
      };
    }
    let count = 0;
    let firstMissing: string | null = null;
    const stats: Array<{ id: string; answered: number; total: number }> = [];

    for (const sec of definition.sections) {
      let secAnswered = 0;
      if (sec.type === "likert") {
        for (const item of sec.items) {
          if (likertAnswers[item.id] !== undefined) {
            count += 1;
            secAnswered += 1;
          } else if (firstMissing === null) {
            firstMissing = item.id;
          }
        }
      } else {
        for (const item of sec.items) {
          const raw = vasRawInputs[item.id] ?? "";
          if (raw.trim() !== "" && parseVasIntegerInput(raw).ok) {
            count += 1;
            secAnswered += 1;
          } else if (firstMissing === null) {
            firstMissing = item.id;
          }
        }
      }
      stats.push({
        id: sec.id,
        answered: secAnswered,
        total: sec.items.length,
      });
    }
    return {
      answeredCount: count,
      firstUnansweredId: firstMissing,
      sectionStats: stats,
    };
  }, [definition, likertAnswers, vasRawInputs]);

  const totalItems = definition?.totalItems ?? 0;
  const remainingCount = Math.max(0, totalItems - answeredCount);
  const progressPercent =
    totalItems > 0 ? Math.round((answeredCount / totalItems) * 100) : 0;

  const invalidIdSet = useMemo(
    () => new Set(missingList.map((m) => m.itemId)),
    [missingList],
  );

  const handleSelectLikert = useCallback((itemId: string, value: number) => {
    setLikertAnswers((prev) =>
      prev[itemId] === value ? prev : { ...prev, [itemId]: value },
    );
    setMissingList((prev) =>
      prev.some((m) => m.itemId === itemId)
        ? prev.filter((m) => m.itemId !== itemId)
        : prev,
    );
    setSubmitError(null);
  }, []);

  const handleVasChange = useCallback((itemId: string, raw: string) => {
    setVasRawInputs((prev) =>
      prev[itemId] === raw ? prev : { ...prev, [itemId]: raw },
    );
    setFieldErrors((prev) => {
      if (!prev[itemId]) return prev;
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
    setMissingList((prev) =>
      prev.some((m) => m.itemId === itemId)
        ? prev.filter((m) => m.itemId !== itemId)
        : prev,
    );
    setSubmitError(null);
  }, []);

  const scrollToItem = useCallback((itemId: string) => {
    const el = document.getElementById(`q-item-${itemId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, []);

  const scrollToSection = useCallback((sectionId: string) => {
    const el = document.getElementById(`q-section-${sectionId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!definition || !stepType || !submissionId || submitting) return;

    const issues: MissingSummaryItem[] = [];
    const nextFieldErrors: Record<string, string> = {};
    const finalAnswers: Record<string, number> = {};

    for (const sec of definition.sections) {
      if (sec.type === "likert") {
        for (const item of sec.items) {
          const val = likertAnswers[item.id];
          if (val === undefined) {
            issues.push({
              itemId: item.id,
              label: itemDisplayMap.get(item.id) ?? item.id,
              reason: "尚未选择选项",
            });
          } else {
            finalAnswers[item.id] = val;
          }
        }
      } else {
        for (const item of sec.items) {
          const raw = vasRawInputs[item.id] ?? "";
          if (raw.trim() === "") {
            const msg = "请填写 0–100 之间的整数";
            nextFieldErrors[item.id] = msg;
            issues.push({
              itemId: item.id,
              label: itemDisplayMap.get(item.id) ?? item.id,
              reason: msg,
            });
          } else {
            const parsed = parseVasIntegerInput(raw);
            if (!parsed.ok) {
              nextFieldErrors[item.id] = parsed.error;
              issues.push({
                itemId: item.id,
                label: itemDisplayMap.get(item.id) ?? item.id,
                reason: parsed.error,
              });
            } else {
              finalAnswers[item.id] = parsed.value;
            }
          }
        }
      }
    }

    if (issues.length > 0) {
      setMissingList(issues);
      setFieldErrors(nextFieldErrors);
      setSubmitError(
        `尚有 ${issues.length} 道题目未完成或格式不符合要求，请补全后再提交。`,
      );
      scrollToItem(issues[0].itemId);
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    setMissingList([]);
    setFieldErrors({});

    try {
      const res = await fetch("/api/study/questionnaire/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          type: stepType,
          ...(sessionNumber !== null ? { sessionNumber } : {}),
          answers: finalAnswers,
          submissionId,
        }),
      });

      if (res.status === 401) {
        router.replace("/");
        return;
      }

      const payload = (await res.json().catch(() => ({}))) as {
        error?: string;
        details?: {
          missingIds?: string[];
          fieldErrors?: Record<string, string>;
        };
      };

      if (!res.ok) {
        if (res.status === 403) {
          // The step may have advanced to COMPLETED (e.g. another tab already
          // submitted). Re-check progress before showing the blocked state.
          if (await isStepCompletedRemote(stepType, sessionNumber)) {
            if (draftKey) {
              try {
                window.sessionStorage.removeItem(draftKey);
              } catch {
                // Ignore storage cleanup failures
              }
            }
            toast.success("该问卷已完成提交", {
              description: "已同步最新进度，正在返回进度页。",
            });
            router.push(`/progress?submitted=${encodeURIComponent(stepLabel)}`);
            router.refresh();
            return;
          }
          setBlockedError({
            status: 403,
            message: payload.error || "当前不允许提交此问卷步骤。",
          });
          setSubmitting(false);
          return;
        }
        if (res.status === 409) {
          setSubmitError(
            payload.error
              ? `${payload.error}（作答草稿可能已失效，请刷新页面后重新作答。）`
              : "当前作答草稿已失效，请刷新页面后重新作答。",
          );
          setSubmitting(false);
          return;
        }
        const serverMissing = payload.details?.missingIds ?? [];
        const serverFieldErrors = payload.details?.fieldErrors ?? {};
        const serverIssues: MissingSummaryItem[] = [];
        for (const id of serverMissing) {
          serverIssues.push({
            itemId: id,
            label: itemDisplayMap.get(id) ?? id,
            reason: "未作答",
          });
        }
        for (const [id, msg] of Object.entries(serverFieldErrors)) {
          if (!serverMissing.includes(id)) {
            serverIssues.push({
              itemId: id,
              label: itemDisplayMap.get(id) ?? id,
              reason: msg,
            });
          }
        }
        if (serverIssues.length > 0) {
          setMissingList(serverIssues);
          setFieldErrors(serverFieldErrors);
          scrollToItem(serverIssues[0].itemId);
        }
        setSubmitError(payload.error || "问卷提交失败，请检查作答内容后重试。");
        setSubmitting(false);
        return;
      }

      if (draftKey) {
        try {
          window.sessionStorage.removeItem(draftKey);
        } catch {
          // Ignore storage cleanup failures
        }
      }

      router.push(`/progress?submitted=${encodeURIComponent(stepLabel)}`);
      router.refresh();
    } catch {
      setSubmitError(
        "网络连接异常，提交未能完成，请重试（您的作答已暂存在当前页面中）。",
      );
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <StudyShell
        participant={participant}
        backHref="/progress"
        maxWidthClassName="max-w-6xl"
      >
        <div className="space-y-5">
          <div className="rounded-2xl border border-separator-border bg-background-primary-default p-7">
            <Skeleton className="h-8 w-64" />
            <SkeletonText lines={2} className="mt-4" />
          </div>
          <div className="rounded-2xl border border-separator-border bg-background-primary-default p-7">
            <Skeleton className="h-6 w-48" />
            <div className="mt-5 space-y-4">
              <Skeleton className="h-28 w-full rounded-xl" />
              <Skeleton className="h-28 w-full rounded-xl" />
            </div>
          </div>
        </div>
      </StudyShell>
    );
  }

  if (blockedError || !definition) {
    return (
      <StudyShell
        participant={participant}
        backHref="/progress"
        maxWidthClassName="max-w-6xl"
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
              ? "当前步骤暂不可访问"
              : "无法打开问卷"}
          </h1>
          <p className="mt-2.5 text-body-regular leading-relaxed text-text-secondary">
            {blockedError?.message || "请返回进度页确认当前已解锁的步骤。"}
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

  return (
    <StudyShell
      participant={participant}
      backHref="/progress"
      maxWidthClassName="max-w-6xl"
    >
      <div className="space-y-6">
        {/* Post-Intervention Completion Guidance Banner */}
        {fromIntervention &&
        stepType === "SESSION_POST" &&
        sessionNumber !== null ? (
          <div
            role="status"
            className="flex items-start gap-3.5 rounded-2xl border border-accent-border bg-accent-surface px-5 py-4"
          >
            <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-status-lime-background text-status-lime-text">
              <RiCheckboxCircleFill className="size-5" aria-hidden />
            </span>
            <div className="min-w-0 space-y-0.5">
              <p className="text-body-semibold text-text-primary">
                你已完成第 {sessionNumber} 节干预环节
              </p>
              <p className="text-body-regular text-text-secondary">
                建议立即完成下方的「第 {sessionNumber} 节 · 节后测量」问卷。
              </p>
            </div>
          </div>
        ) : null}

        {/* Questionnaire Header */}
        <section className="rounded-2xl border border-separator-border bg-background-primary-default px-6 py-6 shadow-xs sm:px-8 sm:py-7">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-1.5">
              <h1 className="text-title-1-semibold text-text-primary">
                {stepLabel}
              </h1>
              <p className="text-body-regular text-text-secondary">
                请按真实感受逐题作答，答案无对错之分，提交后不可修改。
              </p>
            </div>
            <span className="inline-flex w-fit items-center rounded-full border border-separator-border bg-background-secondary-default px-3.5 py-1 text-caption-1-medium text-text-secondary tabular-nums">
              共 {definition.sections.length} 部分 · {totalItems} 题
            </span>
          </div>
        </section>

        {/* Sticky Minimal Progress Dock */}
        <div className="sticky top-[65px] z-[var(--z-sticky)] rounded-2xl border border-separator-border bg-background-primary-default/95 px-4 py-3 shadow-sm backdrop-blur-md sm:px-5">
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:gap-5">
            <div className="min-w-0 lg:w-64 lg:shrink-0">
              <ProgressBar
                label="作答进度"
                value={progressPercent}
                valueLabel={`已答 ${answeredCount} / ${totalItems}`}
                size="md"
              />
            </div>

            <div className="flex flex-1 flex-wrap items-center justify-between gap-2 lg:border-s lg:border-separator-border lg:ps-5">
              <div className="flex flex-wrap items-center gap-1.5">
                {definition.sections.map((section, idx) => {
                  const stat = sectionStats[idx];
                  const secAnswered = stat?.answered ?? 0;
                  const secTotal = stat?.total ?? section.items.length;
                  const isSectionDone =
                    secTotal > 0 && secAnswered === secTotal;

                  return (
                    <button
                      key={section.id}
                      type="button"
                      onClick={() => scrollToSection(section.id)}
                      className={cx(
                        "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-caption-1-medium tabular-nums outline-none transition-colors",
                        "focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                        isSectionDone
                          ? "border-accent-border-strong bg-background-primary-default text-text-primary hover:bg-background-primary-hover"
                          : "border-separator-border bg-background-secondary-default text-text-secondary hover:border-border-button-hover hover:bg-background-secondary-hover hover:text-text-primary",
                      )}
                    >
                      {isSectionDone ? (
                        <RiCheckboxCircleFill
                          className="size-3.5 shrink-0 text-status-lime-text"
                          aria-hidden
                        />
                      ) : null}
                      <span>
                        第 {idx + 1} 部分 · {secAnswered}/{secTotal}
                      </span>
                    </button>
                  );
                })}
              </div>

              {firstUnansweredId ? (
                <Button
                  variant="secondary"
                  size="small"
                  leadingIcon={RiFocus3Line}
                  onClick={() => scrollToItem(firstUnansweredId)}
                  className="shrink-0 rounded-full px-3"
                >
                  定位未答题
                </Button>
              ) : null}
            </div>
          </div>
        </div>

        {/* Missing Items Alert Banner */}
        {missingList.length > 0 || submitError ? (
          <div
            role="alert"
            className="rounded-2xl border border-border-error-default bg-status-rose-background p-5"
          >
            <div className="flex items-start gap-3">
              <RiErrorWarningFill
                className="mt-0.5 size-5 shrink-0 text-status-rose-text"
                aria-hidden
              />
              <div className="min-w-0 flex-1 space-y-3">
                <p className="text-body-semibold text-status-rose-text">
                  {submitError || "存在未作答或格式有误的题目"}
                </p>
                {missingList.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {missingList.map((item) => (
                      <button
                        key={item.itemId}
                        type="button"
                        onClick={() => scrollToItem(item.itemId)}
                        className="cursor-pointer rounded-lg border border-border-error-default bg-background-primary-default px-2.5 py-1 text-caption-1-medium text-status-rose-text outline-none transition-colors hover:bg-status-rose-background focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}

        {/* Sections Form */}
        <form onSubmit={handleSubmit} className="space-y-6" noValidate>
          {definition.sections.map((section) =>
            section.type === "likert" ? (
              <LikertSectionCard
                key={section.id}
                section={section}
                answers={likertAnswers}
                invalidIds={invalidIdSet}
                onSelect={handleSelectLikert}
              />
            ) : (
              <VasSectionCard
                key={section.id}
                section={section}
                rawInputs={vasRawInputs}
                fieldErrors={fieldErrors}
                invalidIds={invalidIdSet}
                onChange={handleVasChange}
              />
            ),
          )}

          {/* Clean Submit Footer */}
          <section className="rounded-2xl border border-separator-border bg-background-primary-default px-6 py-5 shadow-xs sm:px-8 sm:py-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                {remainingCount > 0 && firstUnansweredId ? (
                  <button
                    type="button"
                    onClick={() => scrollToItem(firstUnansweredId)}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-2lg px-2 py-1 text-body-medium text-text-secondary outline-none transition-colors hover:bg-background-secondary-default hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                  >
                    <RiFocus3Line className="size-4.5 shrink-0 text-accent-text" aria-hidden />
                    <span>还有 {remainingCount} 题未完成，点击定位</span>
                  </button>
                ) : (
                  <p className="inline-flex items-center gap-2 text-body-semibold text-status-lime-text">
                    <RiCheckboxCircleFill className="size-5 shrink-0" aria-hidden />
                    <span>全部 {totalItems} 题已完成，可以提交问卷</span>
                  </p>
                )}
              </div>

              <Button
                type="submit"
                variant="primary"
                disabled={submitting}
                leadingIcon={submitting ? undefined : RiSendPlane2Line}
                className="h-11 w-full rounded-xl px-7 text-body-semibold sm:w-auto"
              >
                {submitting ? (
                  <span className="inline-flex items-center gap-2">
                    <SpinnerGlyph size="sm" className="text-current" />
                    正在提交…
                  </span>
                ) : (
                  "提交问卷"
                )}
              </Button>
            </div>
          </section>
        </form>
      </div>
    </StudyShell>
  );
}
