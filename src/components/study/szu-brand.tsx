import { cx } from "@/utils/cx";

export type SzuEmblemSize = "sm" | "md" | "lg";
export type SzuBrandLockupVariant = "navbar" | "hero" | "compact" | "footer";

const EMBLEM_SIZES: Record<SzuEmblemSize, { className: string; px: number }> = {
  sm: { className: "size-8", px: 32 },
  md: { className: "size-10", px: 40 },
  lg: { className: "size-14", px: 56 },
};

export interface SzuEmblemProps {
  size?: SzuEmblemSize;
  className?: string;
}

export function SzuEmblem({ size = "md", className }: SzuEmblemProps) {
  const { className: sizeClass, px } = EMBLEM_SIZES[size];
  return (
    <span
      className={cx("relative inline-flex shrink-0 items-center justify-center", sizeClass, className)}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/szu-emblem.svg"
        alt="深圳大学校徽"
        width={px}
        height={px}
        decoding="async"
        className="theme-logo-light size-full object-contain"
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/szu-emblem-dark.svg"
        alt="深圳大学校徽"
        width={px}
        height={px}
        decoding="async"
        className="theme-logo-dark size-full object-contain"
      />
    </span>
  );
}

export interface SzuBrandLockupProps {
  variant?: SzuBrandLockupVariant;
  className?: string;
}

export function SzuBrandLockup({
  variant = "navbar",
  className,
}: SzuBrandLockupProps) {
  if (variant === "hero") {
    return (
      <div className={cx("inline-flex items-center gap-4", className)}>
        <SzuEmblem size="lg" />
        <div className="min-w-0 space-y-0.5">
          <p className="text-title-2-semibold tracking-tight text-text-primary">
            深圳大学心理学院
          </p>
          <p className="text-body-medium text-text-secondary">
            School of Psychology, Shenzhen University
          </p>
        </div>
      </div>
    );
  }

  if (variant === "compact") {
    return (
      <div className={cx("inline-flex min-w-0 items-center gap-3", className)}>
        <SzuEmblem size="sm" />
        <div className="min-w-0">
          <p className="truncate text-headline-semibold text-text-primary">
            研究二远程施测平台
          </p>
          <p className="hidden truncate text-body-2-medium text-text-secondary sm:block">
            深圳大学心理学院
          </p>
        </div>
      </div>
    );
  }

  if (variant === "footer") {
    return (
      <div className={cx("flex items-center gap-3.5", className)}>
        <SzuEmblem size="md" />
        <div className="min-w-0 space-y-0.5">
          <p className="text-body-semibold text-text-primary">
            深圳大学心理学院 · School of Psychology, Shenzhen University
          </p>
          <p className="text-body-regular text-text-secondary">
            研究二远程施测平台 · 明心致理，笃行致远
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={cx("inline-flex min-w-0 items-center gap-3", className)}>
      <SzuEmblem size="md" />
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="truncate text-headline-semibold text-text-primary">
            深圳大学心理学院
          </span>
          <span
            aria-hidden
            className="hidden h-4 w-px bg-separator-border-strong md:inline-block"
          />
          <span className="hidden truncate text-body-medium text-text-secondary md:inline">
            研究二远程施测平台
          </span>
        </div>
        <p className="hidden truncate text-body-2-medium text-text-tertiary sm:block">
          School of Psychology, Shenzhen University
        </p>
      </div>
    </div>
  );
}
