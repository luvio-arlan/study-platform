import type { HTMLAttributes, Ref } from "react";
import { cx, sortCx } from "@/utils/cx";

/**
 * 12×12 status indicator: a 6px solid dot centered on a soft tinted halo.
 * All colors are bound strictly to semantic CSS tokens in `styles/theme.css`.
 */

export type StatusDotColor = "green" | "yellow" | "indigo" | "rose" | "neutral";

export interface StatusDotProps extends HTMLAttributes<HTMLSpanElement> {
  color?: StatusDotColor;
  ref?: Ref<HTMLSpanElement>;
}

const styles = sortCx({
  base: "inline-flex size-3 shrink-0 items-center justify-center rounded-full",
  halo: {
    green: "bg-status-dot-green-halo",
    yellow: "bg-status-dot-yellow-halo",
    indigo: "bg-status-dot-indigo-halo",
    rose: "bg-status-dot-rose-halo",
    neutral: "bg-status-dot-neutral-halo",
  },
  dot: {
    green: "bg-status-dot-green",
    yellow: "bg-status-dot-yellow",
    indigo: "bg-status-dot-indigo",
    rose: "bg-status-dot-rose",
    neutral: "bg-status-dot-neutral",
  },
});

export function StatusDot({
  color = "green",
  className,
  ref,
  ...props
}: StatusDotProps) {
  return (
    <span
      ref={ref}
      aria-hidden
      className={cx(styles.base, styles.halo[color], className)}
      {...props}
    >
      <span className={cx("size-1.5 rounded-full", styles.dot[color])} />
    </span>
  );
}
