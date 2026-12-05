"use client";

import { useEffect, useRef, useState } from "react";
import {
  RiCheckLine,
  RiCheckboxCircleFill,
  RiExternalLinkLine,
  RiFileCopyLine,
  RiInformationLine,
  RiKey2Line,
  RiPaletteLine,
} from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { toast } from "@/components/base/toast/toast";
import {
  GROUP1_FALLBACK_HINT,
  GROUP1_OPERATIONAL_NOTES,
  GROUP1_OPERATIONAL_NOTES_TITLE,
  getGroup1SessionGuide,
} from "@/domain/group1-guide";
import { cx } from "@/utils/cx";

export interface Group1InterventionViewProps {
  sessionNumber: number;
  theraissistAccount: string | null;
  externalUrl: string | null;
  stepOneDone: boolean;
  clickingExternal: boolean;
  canComplete: boolean;
  onOpenExternal: () => void;
  onRequestComplete: () => void;
}

export function Group1InterventionView({
  sessionNumber,
  theraissistAccount,
  externalUrl,
  stepOneDone,
  clickingExternal,
  canComplete,
  onOpenExternal,
  onRequestComplete,
}: Group1InterventionViewProps) {
  const guide = getGroup1SessionGuide(sessionNumber);
  const [copied, setCopied] = useState(false);
  const copiedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
    };
  }, []);

  const handleCopyAccount = async () => {
    if (!theraissistAccount) return;
    try {
      await navigator.clipboard.writeText(theraissistAccount);
      setCopied(true);
      toast.success("已复制绘画系统账号", {
        description: theraissistAccount,
      });
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
      copiedTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copiedTimerRef.current = null;
      }, 2000);
    } catch {
      toast.error("复制失败，请手动选中复制账号");
    }
  };

  return (
    <div className="space-y-5">
      {/* ② 指导语区块：默认完整展开，不折叠 */}
      <section className="rounded-2xl border border-separator-border bg-background-primary-default p-6 shadow-xs sm:p-8">
        <div className="mb-4 flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-separator-border bg-background-secondary-default text-foreground-icon-primary">
            <RiPaletteLine className="size-5" aria-hidden />
          </span>
          <h2 className="text-title-3-semibold text-text-primary">
            本节主题指导语
          </h2>
        </div>

        <div className="space-y-4 rounded-xl border border-separator-border bg-background-secondary-default/70 p-5 sm:p-6">
          <p className="text-body-regular leading-relaxed text-text-primary">
            {guide.opening}
          </p>
          <p className="text-body-medium leading-relaxed text-text-primary">
            {guide.prompt}
          </p>
          <p className="text-body-regular leading-relaxed text-text-primary">
            {guide.drawingReminder}
          </p>
        </div>
      </section>

      {/* ③ 账号提示（仅组 1 显示） */}
      <section className="rounded-2xl border border-accent-border-strong bg-background-primary-default p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border border-separator-border bg-accent-surface text-accent-text">
              <RiKey2Line className="size-4.5" aria-hidden />
            </span>
            <div className="space-y-1">
              <h2 className="text-body-semibold text-text-primary">
                绘画系统登录账号
              </h2>
              {theraissistAccount ? (
                <p className="text-body-regular leading-relaxed text-text-primary">
                  请使用账号{" "}
                  <span className="inline-flex items-center rounded-lg border border-separator-border bg-background-secondary-default px-2.5 py-0.5 font-mono text-body-semibold text-text-primary">
                    {theraissistAccount}
                  </span>{" "}
                  登录绘画系统，无需密码
                </p>
              ) : (
                <p className="text-body-regular leading-relaxed text-text-secondary">
                  暂未配置绘画系统账号，请联系研究团队获取您的专属登录账号。
                </p>
              )}
            </div>
          </div>

          {theraissistAccount ? (
            <Button
              variant="secondary"
              size="small"
              leadingIcon={copied ? RiCheckLine : RiFileCopyLine}
              onClick={() => void handleCopyAccount()}
              className="shrink-0 rounded-xl"
            >
              {copied ? "已复制" : "复制账号"}
            </Button>
          ) : null}
        </div>
      </section>

      {/* ④ 操作要点（8 节相同，逐字显示） */}
      <section className="rounded-2xl border border-separator-border bg-background-primary-default p-6 shadow-xs sm:p-8">
        <div className="mb-4 flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-separator-border bg-background-secondary-default text-foreground-icon-primary">
            <RiInformationLine className="size-5" aria-hidden />
          </span>
          <h2 className="text-title-3-semibold text-text-primary">
            {GROUP1_OPERATIONAL_NOTES_TITLE}
          </h2>
        </div>

        <ol className="space-y-3 rounded-xl border border-separator-border bg-background-secondary-default/55 p-5 sm:p-6">
          {GROUP1_OPERATIONAL_NOTES.map((note, idx) => (
            <li
              key={note}
              className="flex items-start gap-3 text-body-regular leading-relaxed text-text-primary"
            >
              <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-background-tertiary-default text-caption-1-semibold text-text-secondary tabular-nums">
                {idx + 1}
              </span>
              <span>{note}</span>
            </li>
          ))}
        </ol>
      </section>

      {/* ⑤ 开始本节干预 & ⑥ 我已完成本节 */}
      <section className="rounded-2xl border border-separator-border bg-background-primary-default p-6 shadow-xs sm:p-8">
        <div className="grid gap-4 md:grid-cols-2">
          {/* ⑤ 开始本节干预 */}
          <div
            className={cx(
              "flex flex-col justify-between gap-4 rounded-2xl border p-5 transition-colors",
              stepOneDone
                ? "border-separator-border bg-background-primary-default"
                : "border-accent-border-strong bg-background-primary-default shadow-2xs",
            )}
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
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
              <p className="pt-1 text-body-2-regular text-text-secondary">
                读完上方指导语与操作要点后，点击下方按钮在新窗口打开 TherAIssist。
              </p>
            </div>

            <div className="space-y-2">
              <Button
                variant={stepOneDone ? "secondary" : "primary"}
                trailingIcon={RiExternalLinkLine}
                disabled={!externalUrl || clickingExternal}
                onClick={onOpenExternal}
                className="h-11 w-full rounded-xl text-body-semibold"
              >
                开始本节干预
              </Button>
              <p className="text-caption-1-regular text-text-tertiary">
                {GROUP1_FALLBACK_HINT}
              </p>
            </div>
          </div>

          {/* ⑥ 我已完成本节 */}
          <div
            className={cx(
              "flex flex-col justify-between gap-4 rounded-2xl border p-5 transition-colors",
              stepOneDone
                ? "border-accent-border-strong bg-background-primary-default shadow-2xs"
                : "border-separator-border bg-background-secondary-default/60",
            )}
          >
            <div className="space-y-1.5">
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
              <p className="pt-1 text-body-2-regular text-text-secondary">
                {stepOneDone
                  ? "完成绘画与对话并点「结束对话」后，点击下方按钮进入本节节后测量。"
                  : "请先点击左侧「开始本节干预」打开绘画系统后，此按钮将自动启用。"}
              </p>
            </div>

            <Button
              variant="primary"
              disabled={!canComplete}
              leadingIcon={RiCheckboxCircleFill}
              onClick={onRequestComplete}
              className="h-11 w-full rounded-xl text-body-semibold"
            >
              我已完成本节
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
