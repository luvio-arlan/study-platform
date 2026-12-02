"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  RiCheckboxCircleLine,
  RiErrorWarningFill,
  RiFileShield2Line,
  RiShieldCheckLine,
} from "@remixicon/react";
import { Chip } from "@/components/base/badges/chip";
import { Button } from "@/components/base/buttons/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { SpinnerGlyph } from "@/components/base/spinner/spinner";
import { toast } from "@/components/base/toast/toast";
import { StudyShell } from "@/components/study/study-shell";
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

export interface ConsentFormProps {
  participant: ParticipantIdentity;
}

export function ConsentForm({ participant }: ConsentFormProps) {
  const router = useRouter();
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
        <article className="overflow-hidden rounded-2xl border border-separator-border bg-background-primary-default shadow-xs">
          {/* Formal Ethics Document Header */}
          <header className="border-b border-separator-border bg-background-secondary-default/45 px-6 py-7 text-center sm:px-10 sm:py-9">
            <div className="mx-auto mb-4 flex size-11 items-center justify-center rounded-xl border border-separator-border bg-background-primary-default text-foreground-icon-primary shadow-2xs">
              <RiFileShield2Line className="size-5.5" aria-hidden />
            </div>

            <div className="space-y-0.5">
              {CONSENT_INSTITUTION_LINES.map((line) => (
                <p
                  key={line}
                  className="text-body-2-medium tracking-wide text-text-secondary"
                >
                  {line}
                </p>
              ))}
            </div>

            <h1 className="mt-3 text-title-1-semibold tracking-tight text-text-primary sm:text-display-4-semibold">
              {CONSENT_TITLE}
            </h1>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <Chip variant="caption" color="neutral">
                {CONSENT_VERSION}
              </Chip>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-separator-border bg-background-primary-default px-3 py-1 text-caption-1-medium text-text-secondary">
                <span>当前签署编号：</span>
                <span className="font-mono text-caption-1-semibold text-text-primary tabular-nums">
                  {participant.code}
                </span>
              </span>
            </div>
          </header>

          {/* Structured Study Metadata Table */}
          <div className="border-b border-separator-border px-6 py-6 sm:px-10">
            <dl className="overflow-hidden rounded-xl border border-separator-border divide-y divide-separator-border">
              {CONSENT_METADATA_ROWS.map((row) => (
                <div
                  key={row.label}
                  className="grid grid-cols-1 sm:grid-cols-[10rem_1fr]"
                >
                  <dt className="bg-background-secondary-default/55 px-4 py-3 text-body-2-semibold text-text-secondary sm:border-r sm:border-separator-border">
                    {row.label}
                  </dt>
                  <dd className="bg-background-primary-default px-4 py-3 text-body-regular text-text-primary">
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Full Verbatim Consent Sections */}
          <div className="space-y-6 px-6 py-7 sm:px-10 sm:py-8">
            {CONSENT_SECTIONS.map((section, index) => (
              <section key={section.title} className="space-y-2.5">
                <div className="flex items-baseline gap-2.5">
                  <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-md border border-separator-border bg-background-secondary-default text-caption-1-semibold text-text-secondary tabular-nums">
                    {index + 1}
                  </span>
                  <h2 className="text-headline-semibold text-text-primary">
                    {section.title}
                  </h2>
                </div>
                <div className="space-y-2.5 pl-0 sm:pl-8.5">
                  {section.paragraphs.map((paragraph) => (
                    <p
                      key={paragraph}
                      className="text-body-regular leading-7 text-text-primary"
                    >
                      {paragraph}
                    </p>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </article>

        {/* Independent Electronic Signing Card */}
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-accent-border-strong bg-background-primary-default p-6 shadow-sm sm:p-8"
          noValidate
        >
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-accent-border bg-accent-surface text-accent-text">
              <RiShieldCheckLine className="size-4.5" aria-hidden />
            </span>
            <h2 className="text-title-3-semibold text-text-primary">
              {CONSENT_DECLARATION_TITLE}
            </h2>
          </div>

          <div
            className={cx(
              "mt-5 rounded-xl border p-4 transition-colors sm:p-5",
              confirmed
                ? "border-accent-border-strong bg-accent-surface"
                : "border-separator-border bg-background-secondary-default/45",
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
              className="items-start gap-3 [&>span:first-child]:mt-1"
            >
              <span className="block text-body-regular leading-7 text-text-primary">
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
              <p className="text-body-2-medium text-status-rose-text">{error}</p>
            </div>
          ) : null}

          <div className="mt-6 space-y-2.5">
            <Button
              type="submit"
              variant="primary"
              disabled={!confirmed || submitting}
              leadingIcon={submitting ? undefined : RiCheckboxCircleLine}
              className="h-12 w-full rounded-xl text-body-semibold"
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

            <p className="text-center text-caption-1-regular text-text-secondary">
              {CONSENT_SIGNING_HINT}
            </p>
          </div>
        </form>
      </div>
    </StudyShell>
  );
}
