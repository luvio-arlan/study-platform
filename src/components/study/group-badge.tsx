import { GROUP_SHORT_NAMES } from "@/components/study/types";
import type { StudyGroup } from "@/domain/scales";
import { cx } from "@/utils/cx";

const GROUP_DOT_CLASS: Record<StudyGroup, string> = {
  G1: "bg-group-g1",
  G2: "bg-group-g2",
  G3: "bg-group-g3",
};

export interface GroupBadgeProps {
  group: StudyGroup;
  size?: "sm" | "md";
  className?: string;
}

export function GroupBadge({
  group,
  size = "md",
  className,
}: GroupBadgeProps) {
  return (
    <span
      className={cx(
        "inline-flex items-center rounded-full border border-separator-border bg-background-primary-default text-text-primary shadow-2xs whitespace-nowrap",
        size === "sm"
          ? "gap-1.5 px-2.5 py-0.5 text-caption-1-medium"
          : "gap-2 px-3 py-1 text-body-2-medium",
        className,
      )}
    >
      <span
        aria-hidden
        className={cx("size-1.5 shrink-0 rounded-full", GROUP_DOT_CLASS[group])}
      />
      <span>{GROUP_SHORT_NAMES[group]}</span>
    </span>
  );
}
