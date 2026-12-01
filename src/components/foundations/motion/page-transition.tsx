"use client";

import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";
import { cx } from "@/utils/cx";

export function GlobalMotionProvider({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

export function PageTransition({
  children,
  variant = "fade",
  className,
}: {
  children: ReactNode;
  variant?: "fade" | "enter";
  className?: string;
}) {
  return (
    <div
      className={cx(
        variant === "enter" ? "animate-page-enter" : "animate-page-fade",
        className,
      )}
    >
      {children}
    </div>
  );
}
