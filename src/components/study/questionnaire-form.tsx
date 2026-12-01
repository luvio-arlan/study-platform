"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  RiArrowLeftLine,
  RiCheckboxCircleFill,
  RiErrorWarningFill,
  RiLock2Line,
  RiSendPlane2Line,
  RiTimeLine,
} from "@remixicon/react";
import { Chip } from "@/components/base/badges/chip";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { ProgressBar } from "@/components/base/progress/progress";
import { Skeleton, SkeletonText } from "@/components/base/skeleton/skeleton";
import { SpinnerGlyph } from "@/components/base/spinner/spinner";
import { toast } from "@/components/base/toast/toast";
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
  type LikertSection,
  type NumericSection,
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
}

interface MissingSummaryItem {
  itemId: string;
  label: string;
  reason: string;
}

function LikertSectionCard({
  section,
  answers,
  invalidIds,
  onSelect,
}: {
  section: LikertSection;
  answers: Record<string, number>;
  invalidIds: Set<string>;
  onSelect: (itemId: string, value: number) => void;
}) {
  const isSevenPoint = section.options.length === 7;

  return (
    <section className="rounded-3xl border border-separator-border bg-background-primary-default p-6 shadow-xs sm:p-8">
      <div className="space-y-2.5 border-b border-separator-border pb-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-title-2-semibold text-text-primary">
            {section.title}
          </h2>
          <Chip variant="caption" color="soft">
            共 {section.items.length} 题
          </Chip>
        </div>
        <p className="text-body-regular leading-relaxed text-text-secondary">
          {section.instruction}
        </p>
        {section.stem ? (
          <div className="rounded-2xl border border-separator-border bg-background-secondary-default px-4 py-3">
            <p className="text-headline-medium text-text-primary">
              {section.stem}
            </p>
          </div>
        ) : null}
        <div className="flex flex-wrap gap-x-4 gap-y-1.5 pt-1 text-caption-1-medium text-text-secondary">
          {section.options.map((opt) => (
            <span key={opt.value}>{opt.verbatim}</span>
          ))}
        </div>
      </div>

      <div className="mt-6 space-y-5">
        {section.items.map((item) => {
          const selected = answers[item.id];
          const isInvalid = invalidIds.has(item.id);

          return (
            <div
              key={item.id}
              id={`q-item-${item.id}`}
              className={cx(
                "scroll-mt-32 rounded-2xl border p-4 transition-colors sm:p-5",
                isInvalid
                  ? "border-border-error-default bg-background-tertiary-error/50"
                  : selected !== undefined
                    ? "border-separator-border bg-background-secondary-default/40"
                    : "border-separator-border bg-background-primary-default",
              )}
            >
              <div className="mb-3.5 flex items-start justify-between gap-3">
                <p className="text-headline-medium leading-relaxed text-text-primary">
                  <span className="me-2 inline-flex size-6 items-center justify-center rounded-lg bg-background-secondary-default text-caption-1-semibold text-text-secondary tabular-nums">
                    {item.index}
                  </span>
                  {item.text}
                </p>
                {isInvalid ? (
                  <Chip variant="caption" color="rose" className="shrink-0">
                    未作答
                  </Chip>
                ) : selected !== undefined ? (
                  <RiCheckboxCircleFill
                    className="mt-0.5 size-5 shrink-0 text-status-lime-text"
                    aria-hidden
                  />
                ) : null}
              </div>

              <div
                role="radiogroup"
                aria-label={`${section.title} 第 ${item.index} 题：${item.text}`}
                className={cx(
                  "grid gap-2",
                  isSevenPoint
                    ? "grid-cols-2 sm:grid-cols-4 lg:grid-cols-7"
                    : "grid-cols-2 sm:grid-cols-5",
                )}
              >
                {section.options.map((opt) => {
                  const isChosen = selected === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={isChosen}
                      onClick={() => onSelect(item.id, opt.value)}
                      className={cx(
                        "flex min-h-14 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border px-2.5 py-2.5 text-center transition-all duration-150",
                        "outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring focus-visible:ring-offset-2",
                        isChosen
                          ? "border-accent-600 bg-accent-600 text-text-white shadow-xs"
                          : "border-border-button-default bg-background-primary-default text-text-primary hover:border-border-button-hover hover:bg-background-secondary-default",
                      )}
                    >
                      <span
                        className={cx(
                          "text-headline-semibold tabular-nums",
                          isChosen ? "text-text-white" : "text-text-primary",
                        )}
                      >
                        {opt.value}
                      </span>
                      <span
                        className={cx(
                          "text-caption-1-medium leading-snug",
                          isChosen ? "text-text-white" : "text-text-secondary",
                        )}
                      >
                        {opt.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function VasSectionCard({
  section,
  rawInputs,
  fieldErrors,
  invalidIds,
  onChange,
}: {
  section: NumericSection;
  rawInputs: Record<string, string>;
  fieldErrors: Record<string, string>;
  invalidIds: Set<string>;
  onChange: (itemId: string, raw: string) => void;
}) {
  return (
    <section className="rounded-3xl border border-separator-border bg-background-primary-default p-6 shadow-xs sm:p-8">
      <div className="space-y-2.5 border-b border-separator-border pb-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-title-2-semibold text-text-primary">
            {section.title}
          </h2>
          <Chip variant="caption" color="soft">
            共 {section.items.length} 题 · 0–100 整数
          </Chip>
        </div>
        <p className="text-body-regular leading-relaxed text-text-secondary">
          {section.instruction}
        </p>
      </div>

      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        {section.items.map((item) => {
          const raw = rawInputs[item.id] ?? "";
          const parsed = raw.trim() === "" ? null : parseVasIntegerInput(raw);
          const inlineError =
            fieldErrors[item.id] || (parsed && !parsed.ok ? parsed.error : "");
          const isInvalid = invalidIds.has(item.id) || Boolean(inlineError);
          const isValidFilled = parsed !== null && parsed.ok;

          return (
            <div
              key={item.id}
              id={`q-item-${item.id}`}
              className={cx(
                "scroll-mt-32 rounded-2xl border p-5 transition-colors",
                isInvalid
                  ? "border-border-error-default bg-background-tertiary-error/50"
                  : isValidFilled
                    ? "border-separator-border bg-background-secondary-default/40"
                    : "border-separator-border bg-background-primary-default",
              )}
            >
              <div className="mb-3 flex items-start justify-between gap-2">
                <p className="text-headline-medium text-text-primary">
                  <span className="me-2 inline-flex size-6 items-center justify-center rounded-lg bg-background-secondary-default text-caption-1-semibold text-text-secondary tabular-nums">
                    {item.index}
                  </span>
                  {item.text}
                </p>
                {isValidFilled ? (
                  <RiCheckboxCircleFill
                    className="size-5 shrink-0 text-status-lime-text"
                    aria-hidden
                  />
                ) : null}
              </div>

              <Input
                aria-label={item.text}
                inputMode="numeric"
                placeholder="请输入 0–100 之间的整数"
                value={raw}
                onChange={(val) => onChange(item.id, val)}
                isInvalid={isInvalid}
                errorMessage={inlineError || "请输入 0–100 之间的整数"}
                hint="仅接受 0 至 100 的整数（0＝完全没有，100＝极其强烈）。"
                fieldClassName="h-12 rounded-xl"
                inputClassName="text-headline-medium tabular-nums"
              />
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function QuestionnaireForm({ stepSlug }: QuestionnaireFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const stepType: QuestionnaireStepType | null =
    routeSlugToQuestionnaireType(stepSlug);
  const rawSessionParam = searchParams.get("session");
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
    null,
  );
  const [openMeta, setOpenMeta] = useState<QuestionnaireOpenResponse | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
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

  const stepLabel = useMemo(() => {
    if (!stepType) return "未知问卷";
    return getStepLabel(stepType, sessionNumber);
  }, [stepType, sessionNumber]);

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

  useEffect(() => {
    let active = true;

    async function init() {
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
        const [meRes, openRes] = await Promise.all([
          fetch("/api/auth/me", { method: "GET", cache: "no-store" }),
          fetch("/api/study/questionnaire/open", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            cache: "no-store",
            body: JSON.stringify({
              type: stepType,
              ...(sessionNumber !== null ? { sessionNumber } : {}),
            }),
          }),
        ]);

        if (!active) return;
        if (openRes.status === 401 || meRes.status === 401) {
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

        setOpenMeta(openData as QuestionnaireOpenResponse);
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
  }, [router, stepType, sessionNumber]);

  const answeredCount = useMemo(() => {
    if (!definition) return 0;
    let count = 0;
    for (const sec of definition.sections) {
      if (sec.type === "likert") {
        for (const item of sec.items) {
          if (likertAnswers[item.id] !== undefined) count += 1;
        }
      } else {
        for (const item of sec.items) {
          const raw = vasRawInputs[item.id] ?? "";
          if (raw.trim() !== "" && parseVasIntegerInput(raw).ok) {
            count += 1;
          }
        }
      }
    }
    return count;
  }, [definition, likertAnswers, vasRawInputs]);

  const totalItems = definition?.totalItems ?? 0;
  const progressPercent =
    totalItems > 0 ? Math.round((answeredCount / totalItems) * 100) : 0;

  const invalidIdSet = useMemo(
    () => new Set(missingList.map((m) => m.itemId)),
    [missingList],
  );

  const handleSelectLikert = (itemId: string, value: number) => {
    setLikertAnswers((prev) => ({ ...prev, [itemId]: value }));
    setMissingList((prev) => prev.filter((m) => m.itemId !== itemId));
    setSubmitError(null);
  };

  const handleVasChange = (itemId: string, raw: string) => {
    setVasRawInputs((prev) => ({ ...prev, [itemId]: raw }));
    setFieldErrors((prev) => {
      if (!prev[itemId]) return prev;
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
    setMissingList((prev) => prev.filter((m) => m.itemId !== itemId));
    setSubmitError(null);
  };

  const scrollToItem = (itemId: string) => {
    const el = document.getElementById(`q-item-${itemId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!definition || !stepType || submitting) return;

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
          setBlockedError({
            status: 403,
            message: payload.error || "当前不允许提交此问卷步骤。",
          });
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

      toast.success("提交成功", {
        description: `${stepLabel}已保存。`,
      });
      router.push(
        `/progress?submitted=${encodeURIComponent(stepLabel)}`,
      );
      router.refresh();
    } catch {
      setSubmitError("网络连接异常，提交未能完成，请重试（您的作答仍保留在页面中）。");
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <StudyShell participant={participant} backHref="/progress">
        <div className="space-y-6">
          <div className="rounded-3xl border border-separator-border bg-background-primary-default p-7">
            <Skeleton className="h-7 w-64" />
            <SkeletonText lines={2} className="mt-4" />
          </div>
          <div className="rounded-3xl border border-separator-border bg-background-primary-default p-7">
            <Skeleton className="h-6 w-48" />
            <div className="mt-5 space-y-4">
              <Skeleton className="h-28 w-full rounded-2xl" />
              <Skeleton className="h-28 w-full rounded-2xl" />
            </div>
          </div>
        </div>
      </StudyShell>
    );
  }

  if (blockedError || !definition) {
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
              className="h-11 rounded-2xl px-6"
            >
              返回进度页
            </Button>
          </div>
        </div>
      </StudyShell>
    );
  }

  return (
    <StudyShell participant={participant} backHref="/progress">
      <div className="space-y-6">
        {/* Questionnaire Header */}
        <section className="rounded-3xl border border-separator-border bg-background-primary-default p-6 shadow-xs sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Chip variant="subtle" color="blue">
                  {definition.kind === "LONG"
                    ? "完整量表 · 共 31 题"
                    : "状态量表 · 共 26 题"}
                </Chip>
                {openMeta?.openedAtShanghai ? (
                  <Chip variant="caption" color="soft" className="gap-1 px-2">
                    <RiTimeLine className="size-3.5" aria-hidden />
                    打开时间：{openMeta.openedAtShanghai}
                  </Chip>
                ) : null}
              </div>
              <h1 className="text-title-1-semibold text-text-primary">
                {stepLabel}
              </h1>
              <p className="text-body-regular text-text-secondary">
                请逐题作答，全部题目均为必答。答案无对错之分，请根据您的真实感受作答；提交后不可修改。
              </p>
            </div>
          </div>
        </section>

        {/* Sticky Answer Progress Bar */}
        <div className="sticky top-[65px] z-20 rounded-2xl border border-separator-border bg-background-primary-default/95 px-5 py-3.5 shadow-sm backdrop-blur-md">
          <ProgressBar
            label="当前作答进度"
            value={progressPercent}
            valueLabel={`已作答 ${answeredCount} / ${totalItems} 题（${progressPercent}%）`}
            size="md"
          />
        </div>

        {/* Missing Items Alert Banner */}
        {missingList.length > 0 || submitError ? (
          <div
            role="alert"
            className="rounded-3xl border border-border-error-default bg-background-tertiary-error p-5"
          >
            <div className="flex items-start gap-3">
              <RiErrorWarningFill
                className="mt-0.5 size-5 shrink-0 text-text-error-primary"
                aria-hidden
              />
              <div className="min-w-0 flex-1 space-y-2.5">
                <p className="text-headline-medium text-text-error-primary">
                  {submitError || "存在未作答或格式有误的题目"}
                </p>
                {missingList.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {missingList.map((item) => (
                      <button
                        key={item.itemId}
                        type="button"
                        onClick={() => scrollToItem(item.itemId)}
                        className="cursor-pointer rounded-xl border border-border-error-default bg-background-primary-default px-2.5 py-1 text-caption-1-medium text-text-error-primary transition-colors hover:bg-notification-error-background"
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

          {/* Submit Footer Card */}
          <section className="rounded-3xl border border-separator-border bg-background-primary-default p-6 shadow-xs sm:p-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="text-headline-medium text-text-primary">
                  确认并提交本份问卷
                </p>
                <p className="text-body-regular text-text-secondary">
                  当前已作答{" "}
                  <span className="text-body-semibold text-text-primary tabular-nums">
                    {answeredCount} / {totalItems}
                  </span>{" "}
                  题。提交后系统将记录北京时间并自动解锁下一步。
                </p>
              </div>
              <Button
                type="submit"
                variant="primary"
                disabled={submitting}
                leadingIcon={submitting ? undefined : RiSendPlane2Line}
                className="h-12 w-full rounded-2xl px-7 text-headline-medium sm:w-auto"
              >
                {submitting ? (
                  <span className="inline-flex items-center gap-2">
                    <SpinnerGlyph size="sm" className="text-text-white" />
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
