"use client";

import { memo, type KeyboardEvent } from "react";
import { RiCheckboxCircleFill } from "@remixicon/react";
import { Input } from "@/components/base/input/input";
import type {
  LikertItem,
  LikertSection,
  NumericItem,
  NumericSection,
  ScaleOption,
} from "@/domain/scales";
import { parseVasIntegerInput } from "@/domain/scoring";
import { cx } from "@/utils/cx";

interface LikertItemRowProps {
  sectionTitle: string;
  item: LikertItem;
  options: readonly ScaleOption[];
  selected: number | undefined;
  isInvalid: boolean;
  isSevenPoint: boolean;
  onSelect: (itemId: string, value: number) => void;
}

export const LikertItemRow = memo(function LikertItemRow({
  sectionTitle,
  item,
  options,
  selected,
  isInvalid,
  isSevenPoint,
  onSelect,
}: LikertItemRowProps) {
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (!/^[1-9]$/.test(event.key)) return;
    const numericKey = Number(event.key);
    const matched = options.find((opt) => opt.value === numericKey);
    if (!matched) return;
    event.preventDefault();
    onSelect(item.id, matched.value);
  };

  return (
    <div
      id={`q-item-${item.id}`}
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      className={cx(
        "scroll-mt-40 rounded-2xl border p-4 transition-colors outline-none sm:p-5",
        isInvalid
          ? "border-border-error-default bg-background-tertiary-error/50"
          : selected !== undefined
            ? "border-separator-border bg-background-secondary-default/45"
            : "border-separator-border bg-background-primary-default",
      )}
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <p className="text-headline-medium leading-relaxed text-text-primary">
          <span className="me-2.5 inline-flex size-7 items-center justify-center rounded-lg bg-background-secondary-default text-body-semibold text-text-secondary tabular-nums">
            {item.index}
          </span>
          {item.text}
        </p>

        {isInvalid ? (
          <span className="shrink-0 rounded-lg bg-status-rose-background px-2.5 py-1 text-body-2-medium text-status-rose-text">
            未作答
          </span>
        ) : selected !== undefined ? (
          <RiCheckboxCircleFill
            className="mt-1 size-5 shrink-0 text-status-lime-text"
            aria-hidden
          />
        ) : null}
      </div>

      <div
        role="radiogroup"
        aria-label={`${sectionTitle} 第 ${item.index} 题：${item.text}`}
        className={cx(
          "grid gap-2",
          isSevenPoint
            ? "grid-cols-2 sm:grid-cols-4 lg:grid-cols-7"
            : "grid-cols-2 sm:grid-cols-5",
        )}
      >
        {options.map((opt) => {
          const isChosen = selected === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={isChosen}
              onClick={() => onSelect(item.id, opt.value)}
              className={cx(
                "flex min-h-14 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border px-2.5 py-3 text-center transition-all duration-150",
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
                  "text-body-medium leading-snug",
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
});

export function LikertSectionCard({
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
    <section
      id={`q-section-${section.id}`}
      className="scroll-mt-40 rounded-3xl border border-separator-border bg-background-primary-default p-6 shadow-xs sm:p-8"
    >
      <div className="space-y-3 border-b border-separator-border pb-5">
        <h2 className="text-title-2-semibold text-text-primary">
          {section.title}
        </h2>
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
      </div>

      <div className="mt-6 space-y-4">
        {section.items.map((item) => (
          <LikertItemRow
            key={item.id}
            sectionTitle={section.title}
            item={item}
            options={section.options}
            selected={answers[item.id]}
            isInvalid={invalidIds.has(item.id)}
            isSevenPoint={isSevenPoint}
            onSelect={onSelect}
          />
        ))}
      </div>
    </section>
  );
}

interface VasItemCardProps {
  item: NumericItem;
  raw: string;
  fieldError: string;
  isInvalidFlag: boolean;
  onChange: (itemId: string, raw: string) => void;
}

export const VasItemCard = memo(function VasItemCard({
  item,
  raw,
  fieldError,
  isInvalidFlag,
  onChange,
}: VasItemCardProps) {
  const trimmed = raw.trim();
  const parsed = trimmed === "" ? null : parseVasIntegerInput(raw);
  const inlineError = fieldError || (parsed && !parsed.ok ? parsed.error : "");
  const isInvalid = isInvalidFlag || Boolean(inlineError);
  const validValue = parsed !== null && parsed.ok ? parsed.value : null;

  return (
    <div
      id={`q-item-${item.id}`}
      className={cx(
        "scroll-mt-40 rounded-2xl border p-5 transition-colors",
        isInvalid
          ? "border-border-error-default bg-background-tertiary-error/50"
          : validValue !== null
            ? "border-separator-border bg-background-secondary-default/45"
            : "border-separator-border bg-background-primary-default",
      )}
    >
      <div className="mb-4 flex items-start justify-between gap-2">
        <p className="text-headline-medium text-text-primary">
          <span className="me-2.5 inline-flex size-7 items-center justify-center rounded-lg bg-background-secondary-default text-body-semibold text-text-secondary tabular-nums">
            {item.index}
          </span>
          {item.text}
        </p>
        {validValue !== null ? (
          <RiCheckboxCircleFill
            className="mt-1 size-5 shrink-0 text-status-lime-text"
            aria-hidden
          />
        ) : null}
      </div>

      <Input
        aria-label={item.text}
        inputMode="numeric"
        placeholder="输入 0–100 整数"
        value={raw}
        onChange={(val) => onChange(item.id, val)}
        isInvalid={isInvalid}
        errorMessage={inlineError || "请输入 0–100 之间的整数"}
        fieldClassName="h-12 rounded-xl px-3.5"
        inputClassName="text-title-3-semibold tabular-nums"
      />

      {/* Tactile 0–100 Visual Slider synced to integers; neutral until user interacts */}
      <div className="mt-5 space-y-2.5">
        <div className="relative flex h-8 items-center">
          <div
            aria-hidden
            className="h-2 w-full overflow-hidden rounded-full bg-background-tertiary-default"
          >
            {validValue !== null ? (
              <div
                className="h-full rounded-full bg-accent-600 transition-[width] duration-100"
                style={{ width: `${validValue}%` }}
              />
            ) : null}
          </div>

          {validValue !== null ? (
            <span
              aria-hidden
              className="pointer-events-none absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-accent-600 bg-background-primary-default shadow-sm"
              style={{ left: `${validValue}%` }}
            />
          ) : null}

          <input
            type="range"
            min={item.min}
            max={item.max}
            step={1}
            value={validValue ?? 50}
            aria-label={`${item.text} 滑动条`}
            aria-valuetext={
              validValue !== null ? `${validValue} 分` : "尚未选择"
            }
            onChange={(event) => onChange(item.id, event.target.value)}
            onPointerUp={(event) => {
              if (validValue === null) {
                onChange(item.id, event.currentTarget.value);
              }
            }}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </div>

        <div className="flex items-center justify-between text-body-2-medium text-text-secondary">
          <span>0 完全没有</span>
          {validValue !== null ? (
            <span className="text-body-semibold text-text-primary tabular-nums">
              {validValue}
            </span>
          ) : null}
          <span>100 极其强烈</span>
        </div>
      </div>
    </div>
  );
});

export function VasSectionCard({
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
    <section
      id={`q-section-${section.id}`}
      className="scroll-mt-40 rounded-3xl border border-separator-border bg-background-primary-default p-6 shadow-xs sm:p-8"
    >
      <div className="space-y-3 border-b border-separator-border pb-5">
        <h2 className="text-title-2-semibold text-text-primary">
          {section.title}
        </h2>
        <p className="text-body-regular leading-relaxed text-text-secondary">
          {section.instruction}
        </p>
      </div>

      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        {section.items.map((item) => (
          <VasItemCard
            key={item.id}
            item={item}
            raw={rawInputs[item.id] ?? ""}
            fieldError={fieldErrors[item.id] ?? ""}
            isInvalidFlag={invalidIds.has(item.id)}
            onChange={onChange}
          />
        ))}
      </div>
    </section>
  );
}
