"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { RiArrowLeftLine, RiLogoutBoxRLine } from "@remixicon/react";
import { ThemeToggle } from "@/components/application/theme/theme-toggle";
import { Button } from "@/components/base/buttons/button";
import { toast } from "@/components/base/toast/toast";
import { PageTransition } from "@/components/foundations/motion/page-transition";
import { SzuBrandLockup } from "@/components/study/szu-brand";
import {
  GROUP_SHORT_NAMES,
  type ParticipantIdentity,
} from "@/components/study/types";
import { cx } from "@/utils/cx";

export interface StudyShellProps {
  participant?: ParticipantIdentity | null;
  backHref?: string;
  backLabel?: string;
  showLogout?: boolean;
  maxWidthClassName?: string;
  children: ReactNode;
}

export function StudyShell({
  participant,
  backHref,
  backLabel = "返回进度页",
  showLogout = true,
  maxWidthClassName = "max-w-4xl",
  children,
}: StudyShellProps) {
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      const res = await fetch("/api/auth/logout", {
        method: "POST",
        cache: "no-store",
      });
      if (!res.ok) {
        throw new Error("logout failed");
      }
      toast.success("已安全退出登录", {
        description: "您的本次设备会话已释放。",
      });
      router.push("/");
      router.refresh();
    } catch {
      toast.error("退出登录失败", {
        description: "请检查网络连接后重试。",
      });
      setLoggingOut(false);
    }
  };

  return (
    <div className="min-h-screen bg-background-full text-text-primary">
      <header className="sticky top-0 z-[var(--z-header)] border-b border-separator-border bg-background-primary-default/90 backdrop-blur-md">
        <div
          className={cx(
            "mx-auto flex h-16 w-full items-center justify-between gap-3 px-4 sm:px-6",
            maxWidthClassName,
          )}
        >
          <div className="flex min-w-0 items-center gap-3">
            {backHref ? (
              <Button
                variant="secondary"
                size="medium"
                leadingIcon={RiArrowLeftLine}
                onClick={() => router.push(backHref)}
                className="px-3"
              >
                {backLabel}
              </Button>
            ) : (
              <Link
                href="/progress"
                className="inline-flex min-w-0 items-center rounded-2lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              >
                <SzuBrandLockup variant="compact" />
              </Link>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            {participant ? (
              <div className="hidden h-9 items-center gap-2 rounded-full border border-separator-border bg-background-secondary-default/70 px-3.5 sm:inline-flex">
                <span className="text-body-2-semibold text-text-primary tabular-nums">
                  {participant.code}
                </span>
                <span
                  aria-hidden
                  className="h-3.5 w-px bg-separator-border-strong"
                />
                <span className="text-body-2-medium text-text-secondary">
                  {GROUP_SHORT_NAMES[participant.group]}
                </span>
              </div>
            ) : null}

            <ThemeToggle appearance="segmented" size="small" />

            {showLogout && participant ? (
              <Button
                variant="secondary"
                size="medium"
                leadingIcon={RiLogoutBoxRLine}
                disabled={loggingOut}
                onClick={() => void handleLogout()}
                className="px-3"
              >
                {loggingOut ? "退出中…" : "退出登录"}
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <main
        className={cx(
          "mx-auto w-full px-4 py-8 sm:px-6 sm:py-10",
          maxWidthClassName,
        )}
      >
        <PageTransition variant="enter">{children}</PageTransition>
      </main>
    </div>
  );
}
