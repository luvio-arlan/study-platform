"use client";

import { useState, type ComponentType, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  RiBookOpenLine,
  RiCheckboxCircleLine,
  RiCustomerService2Line,
  RiErrorWarningFill,
  RiFileTextLine,
  RiGroupLine,
  RiLock2Line,
  RiPhoneLine,
  RiShieldCheckLine,
  RiUserStarLine,
} from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { SpinnerGlyph } from "@/components/base/spinner/spinner";
import { toast } from "@/components/base/toast/toast";
import { StudyShell } from "@/components/study/study-shell";
import { SzuEmblem } from "@/components/study/szu-brand";
import type { ParticipantIdentity } from "@/components/study/types";
import {
  CONSENT_DECLARATION_TEXT,
  CONSENT_DECLARATION_TITLE,
  CONSENT_INSTITUTION_LINES,
  CONSENT_METADATA_ROWS,
  CONSENT_SECTIONS,
  CONSENT_SIGNING_HINT,
  CONSENT_SUBMIT_LABEL,
  CONSENT_TITLE,
  CONSENT_VERSION,
} from "@/domain/consent";
import { cx } from "@/utils/cx";

type IconComponent = ComponentType<{
  className?: string;
  "aria-hidden"?: boolean | "true" | "false";
}>;

interface MetadataCardConfig {
  icon: IconComponent;
  spanClass: string;
  tabularValue?: boolean;
}

const METADATA_CARD_CONFIG: Record<string, MetadataCardConfig> = {
  课题题目: {
    icon: RiBookOpenLine,
    spanClass: "sm:col-span-3",
  },
  主要研究者: {
    icon: RiUserStarLine,
    spanClass: "sm:col-span-3",
  },
  被试类型: {
    icon: RiGroupLine,
    spanClass: "sm:col-span-2",
  },
  研究联系人: {
    icon: RiCustomerService2Line,
    spanClass: "sm:col-span-2",
  },
  联系电话: {
    icon: RiPhoneLine,
    spanClass: "sm:col-span-2",
    tabularValue: true,
  },
};

export interface ConsentFormProps {
  participant: ParticipantIdentity;
}

export function ConsentForm({ participant }: ConsentFormProps) {
  const router = useRouter();
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [primaryInstitution, ethicsCommittee] = CONSENT_INSTITUTION_LINES;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!confirmed || submitting) return;

    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/study/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ confirmed: true }),
      });

      if (res.status === 401) {
        router.replace("/");
        return;
      }

      const payload = (await res.json().catch(() => ({}))) as {
        error?: string;
        signedAtShanghai?: string;
      };

      if (!res.ok) {
        setError(payload.error || "签署提交失败，请稍后重试。");
        setSubmitting(false);
        return;
      }

      toast.success("已完成知情同意书签署", {
        description: payload.signedAtShanghai
          ? `编号 ${participant.code} · 签署时间 ${payload.signedAtShanghai}`
          : "系统已记录您的签署信息，正在进入研究进度页。",
      });
      router.replace("/progress");
      router.refresh();
    } catch {
      setError("网络连接异常，无法提交签署确认，请检查网络后重试。");
      setSubmitting(false);
    }
  };

  return (
    <StudyShell participant={participant} maxWidthClassName="max-w-3xl">
      <div className="space-y-6">
        <article className="overflow-hidden rounded-2xl border border-separator-border bg-background-primary-default shadow-sm">
          {/* SZU Lychee Crimson Letterhead Accent Bar */}
          <div className="h-1.5 w-full bg-brand-szu" aria-hidden />

          {/* Official Academic Letterhead */}
          <header className="border-b border-separator-border bg-background-secondary-default/35 px-6 pt-8 pb-7 text-center sm:px-10 sm:pt-10 sm:pb-8">
            <div className="mx-auto mb-4 inline-flex size-20 items-center justify-center rounded-full border border-brand-szu-border bg-brand-szu-surface p-2.5 shadow-2xs">
              <SzuEmblem size="lg" />
            </div>

            <div className="space-y-1">
              <p className="text-headline-semibold tracking-[0.14em] text-text-primary">
                {primaryInstitution}
              </p>
              <p className="text-caption-1-medium tracking-[0.06em] text-text-tertiary">
                School of Psychology, Shenzhen University
              </p>
            </div>

            {ethicsCommittee ? (
              <div className="mt-3.5 inline-flex items-center gap-2 rounded-full border border-brand-szu-border bg-brand-szu-surface px-3.5 py-1">
                <span
                  className="size-1.5 shrink-0 rounded-full bg-brand-szu"
                  aria-hidden
                />
                <span className="text-caption-1-semibold tracking-wider text-brand-szu">
                  {ethicsCommittee}
                </span>
              </div>
            ) : null}

            <h1 className="mt-5 text-title-1-semibold tracking-[0.16em] text-text-primary sm:text-display-4-semibold">
              {CONSENT_TITLE}
            </h1>

            {/* Ceremonial Ornamental Divider */}
            <div
              className="mx-auto mt-5 flex max-w-xs items-center justify-center gap-3"
              aria-hidden
            >
              <span className="h-px flex-1 bg-separator-border-strong" />
              <span className="size-1.5 rounded-full bg-brand-szu" />
              <span className="h-px flex-1 bg-separator-border-strong" />
            </div>

            {/* Concise Document Metadata Strip */}
            <div className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-caption-1-medium text-text-secondary">
              <span className="inline-flex items-center gap-1.5">
                <RiFileTextLine
                  className="size-3.5 shrink-0 text-foreground-icon-tertiary"
                  aria-hidden
                />
                <span>{CONSENT_VERSION}</span>
              </span>
              <span
                className="hidden h-3 w-px bg-separator-border-strong sm:inline-block"
                aria-hidden
              />
              <span className="inline-flex items-center gap-1.5 rounded-full border border-separator-border bg-background-primary-default px-3 py-0.5 shadow-2xs">
                <span className="text-text-tertiary">当前签署编号：</span>
                <span className="font-mono text-caption-1-semibold text-text-primary tabular-nums">
                  {participant.code}
                </span>
              </span>
            </div>
          </header>

          {/* Study Basic Information Card Grid */}
          <div className="border-b border-separator-border bg-background-secondary-default/20 px-6 py-6 sm:px-10 sm:py-7">
            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-6">
              {CONSENT_METADATA_ROWS.map((row) => {
                const config = METADATA_CARD_CONFIG[row.label];
                const ItemIcon = config?.icon ?? RiFileTextLine;
                const spanClass = config?.spanClass ?? "sm:col-span-3";

                return (
                  <div
                    key={row.label}
                    className={cx(
                      "flex flex-col justify-between rounded-xl border border-separator-border bg-background-primary-default px-4 py-3.5 shadow-2xs",
                      spanClass,
                    )}
                  >
                    <dt className="flex items-center gap-1.5 text-caption-1-medium text-text-tertiary">
                      <ItemIcon
                        className="size-3.5 shrink-0 text-brand-szu"
                        aria-hidden
                      />
                      <span>{row.label}</span>
                    </dt>
                    <dd
                      className={cx(
                        "mt-1.5 text-body-semibold leading-snug text-text-primary",
                        config?.tabularValue && "font-mono tabular-nums",
                      )}
                    >
                      {row.value}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </div>

          {/* Full Verbatim Consent Sections (All 7 Expanded) */}
          <div className="divide-y divide-separator-border/70 px-6 py-2 sm:px-10 sm:py-3">
            {CONSENT_SECTIONS.map((section, index) => {
              const sectionNumber = String(index + 1).padStart(2, "0");
              const isMultiParagraph = section.paragraphs.length > 1;

              return (
                <section
                  key={section.title}
                  className="py-6 first:pt-7 last:pb-8 sm:py-7"
                >
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-6 min-w-8 shrink-0 items-center justify-center rounded-md border border-brand-szu-border bg-brand-szu-surface px-1.5 font-mono text-caption-1-semibold text-brand-szu tabular-nums">
                      {sectionNumber}
                    </span>
                    <h2 className="text-headline-semibold tracking-tight text-text-primary">
                      {section.title}
                    </h2>
                  </div>

                  <div
                    className={cx(
                      "mt-3.5 pl-0 sm:pl-11",
                      isMultiParagraph ? "space-y-3" : "space-y-2.5",
                    )}
                  >
                    {section.paragraphs.map((paragraph) =>
                      isMultiParagraph ? (
                        <div
                          key={paragraph}
                          className="rounded-lg border border-separator-border/70 border-l-2 border-l-brand-szu-border bg-background-secondary-default/35 px-4 py-3"
                        >
                          <p className="text-body-regular leading-7.5 text-text-primary">
                            {paragraph}
                          </p>
                        </div>
                      ) : (
                        <p
                          key={paragraph}
                          className="text-body-regular leading-7.5 text-text-primary"
                        >
                          {paragraph}
                        </p>
                      ),
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        </article>

        {/* Ceremonial Electronic Signing Block */}
        <form
          onSubmit={handleSubmit}
          className="overflow-hidden rounded-2xl border border-accent-border-strong bg-background-primary-default shadow-sm"
          noValidate
        >
          {/* Ethics & Privacy Assurance Strip */}
          <div className="flex items-center justify-center gap-2 border-b border-separator-border bg-background-secondary-default/55 px-4 py-2.5 text-center text-caption-1-medium text-text-secondary sm:px-8">
            <RiLock2Line
              className="size-3.5 shrink-0 text-brand-szu"
              aria-hidden
            />
            <span>电子签署留痕 · 仅记录编号与时间 · 与问卷数据分表存储</span>
          </div>

          <div className="p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-brand-szu-border bg-brand-szu-surface text-brand-szu">
                  <RiShieldCheckLine className="size-5" aria-hidden />
                </span>
                <div>
                  <h2 className="text-title-3-semibold text-text-primary">
                    {CONSENT_DECLARATION_TITLE}
                  </h2>
                  <p className="text-caption-1-regular text-text-tertiary">
                    请完整阅读上方条款后勾选下方声明以完成本人电子签署
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-1.5 rounded-full border border-separator-border bg-background-secondary-default/65 px-3 py-1 text-caption-1-medium text-text-secondary">
                <span>签署编号</span>
                <span className="font-mono text-caption-1-semibold text-text-primary tabular-nums">
                  {participant.code}
                </span>
              </span>
            </div>

            {/* Interactive Declaration Checkbox Card */}
            <div
              className={cx(
                "mt-5 rounded-xl border p-4 transition-colors duration-200 sm:p-5",
                confirmed
                  ? "border-accent-border-strong bg-accent-surface shadow-2xs"
                  : "border-separator-border bg-background-secondary-default/40 hover:border-separator-border-strong hover:bg-background-secondary-default/65",
              )}
            >
              <Checkbox
                size="md"
                isSelected={confirmed}
                isDisabled={submitting}
                onChange={(selected) => {
                  setConfirmed(selected);
                  if (error) setError(null);
                }}
                className="w-full items-start gap-3.5 [&>span:first-child]:mt-1.5"
              >
                <span className="block text-body-regular leading-7.5 text-text-primary">
                  {CONSENT_DECLARATION_TEXT}
                </span>
              </Checkbox>
            </div>

            {error ? (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-xl border border-border-error-default bg-status-rose-background p-3.5"
              >
                <RiErrorWarningFill
                  className="mt-0.5 size-4.5 shrink-0 text-status-rose-text"
                  aria-hidden
                />
                <p className="text-body-2-medium text-status-rose-text">
                  {error}
                </p>
              </div>
            ) : null}

            {/* Primary Signing Action + Electronic Signature Summary */}
            <div className="mt-6 space-y-4">
              <Button
                type="submit"
                variant="primary"
                disabled={!confirmed || submitting}
                leadingIcon={submitting ? undefined : RiCheckboxCircleLine}
                className="h-12 w-full rounded-xl text-headline-semibold"
              >
                {submitting ? (
                  <span className="inline-flex items-center gap-2">
                    <SpinnerGlyph size="sm" className="text-current" />
                    正在记录签署信息…
                  </span>
                ) : (
                  CONSENT_SUBMIT_LABEL
                )}
              </Button>

              <div className="flex flex-col items-center justify-between gap-2 border-t border-separator-border/80 pt-4 text-caption-1-regular text-text-secondary sm:flex-row">
                <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
                  <span>
                    签署编号：
                    <span className="font-mono text-caption-1-semibold text-text-primary tabular-nums">
                      {participant.code}
                    </span>
                  </span>
                  <span
                    className="h-3 w-px bg-separator-border-strong"
                    aria-hidden
                  />
                  <span>
                    同意书版本：
                    <span className="text-caption-1-medium text-text-primary">
                      {CONSENT_VERSION}
                    </span>
                  </span>
                </div>
                <p className="text-center text-caption-1-regular text-text-tertiary sm:text-right">
                  {CONSENT_SIGNING_HINT}
                </p>
              </div>
            </div>
          </div>
        </form>
      </div>
    </StudyShell>
  );
}
