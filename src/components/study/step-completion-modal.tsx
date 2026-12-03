"use client";

import {
  RiArrowRightLine,
  RiAwardLine,
  RiCalendarScheduleLine,
  RiCheckboxCircleFill,
} from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Modal, ModalBody, ModalFooter } from "@/components/base/modal/modal";
import type { CompletionGuide } from "@/domain/completion-guide";
import type { StepState } from "@/domain/state-machine";
import { cx } from "@/utils/cx";

export interface StepCompletionModalProps {
  guide: CompletionGuide | null;
  onClose: () => void;
  onProceed: (nextStep: StepState) => void;
}

export function StepCompletionModal({
  guide,
  onClose,
  onProceed,
}: StepCompletionModalProps) {
  const isOpen = guide !== null;
  const isNextStep = guide?.kind === "next-step" && guide.nextStep !== null;

  const GuideIcon =
    guide?.kind === "next-step"
      ? RiArrowRightLine
      : guide?.kind === "all-done"
        ? RiAwardLine
        : RiCalendarScheduleLine;

  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      size="md"
      aria-label={guide?.title ?? "步骤完成提示"}
      className="py-5 sm:py-6"
    >
      {guide ? (
        <>
          <ModalBody className="px-5 py-1 sm:px-6">
            <div className="space-y-5">
              {/* Soft Success Anchor + Pill Badge */}
              <div className="flex flex-col items-center text-center">
                <span className="flex size-13 items-center justify-center rounded-full bg-status-lime-background text-status-lime-text">
                  <RiCheckboxCircleFill className="size-7" aria-hidden />
                </span>

                <span className="mt-3.5 inline-flex items-center rounded-full bg-status-lime-background px-3 py-1 text-caption-1-semibold text-status-lime-text">
                  {guide.badge}
                </span>

                <h2 className="mt-3 text-title-2-semibold tracking-tight text-text-primary">
                  {guide.title}
                </h2>
              </div>

              {/* Next-Step Guidance Card */}
              <div
                className={cx(
                  "rounded-2xl border p-4",
                  isNextStep
                    ? "border-accent-border bg-accent-surface"
                    : "border-separator-border bg-background-secondary-default/70",
                )}
              >
                <div className="flex items-start gap-3">
                  <span
                    className={cx(
                      "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl",
                      isNextStep
                        ? "bg-background-primary-default text-accent-text shadow-2xs"
                        : guide.kind === "all-done"
                          ? "bg-status-lime-background text-status-lime-text"
                          : "bg-background-primary-default text-text-secondary shadow-2xs",
                    )}
                  >
                    <GuideIcon className="size-4.5" aria-hidden />
                  </span>

                  <div className="min-w-0 flex-1 space-y-1">
                    <p
                      className={cx(
                        "text-caption-1-semibold",
                        isNextStep ? "text-accent-text" : "text-text-tertiary",
                      )}
                    >
                      下一步建议
                    </p>
                    <p className="text-body-regular leading-relaxed text-text-primary">
                      {guide.suggestion}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </ModalBody>

          <ModalFooter className="mt-4 px-5 sm:px-6">
            {isNextStep && guide.nextStep ? (
              <>
                <Button
                  variant="secondary"
                  onClick={onClose}
                  className="h-10 rounded-xl px-4"
                >
                  先看进度总览
                </Button>
                <Button
                  variant="primary"
                  trailingIcon={RiArrowRightLine}
                  onClick={() => {
                    const target = guide.nextStep;
                    onClose();
                    if (target) onProceed(target);
                  }}
                  className="h-10 rounded-xl px-4"
                >
                  {guide.primaryActionLabel}
                </Button>
              </>
            ) : (
              <Button
                variant="primary"
                onClick={onClose}
                className="h-10 w-full rounded-xl px-5 sm:w-auto"
              >
                {guide.primaryActionLabel}
              </Button>
            )}
          </ModalFooter>
        </>
      ) : null}
    </Modal>
  );
}
