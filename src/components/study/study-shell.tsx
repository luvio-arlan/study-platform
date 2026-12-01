"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  RiArrowLeftLine,
  RiBookOpenLine,
  RiLogoutBoxRLine,
} from "@remixicon/react";
import { Chip } from "@/components/base/badges/chip";
import { Button } from "@/components/base/buttons/button";
import { toast } from "@/components/base/toast/toast";
import { PageTransition } from "@/components/foundations/motion/page-transition";
import {
  GROUP_CHIP_COLORS,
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
      await fetch("/api/auth/logout", {
        method: "POST",
        cache: "no-store",
      });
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
      <header className="sticky top-0 z-30 border-b border-separator-border bg-background-primary-default/90 backdrop-blur-md">
        <div
          className={cx(
            "mx-auto flex w-full items-center justify-between gap-4 px-4 py-3.5 sm:px-6",
            maxWidthClassName,
          )}
        >
          <div className="flex min-w-0 items-center gap-3">
            {backHref ? (
              <Button
                variant="secondary"
                size="small"
                leadingIcon={RiArrowLeftLine}
                onClick={() => router.push(backHref)}
              >
                {backLabel}
              </Button>
            ) : (
              <div className="flex items-center gap-2.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-2xl bg-background-secondary-default text-text-primary border border-border-button-default">
                  <RiBookOpenLine className="size-4.5" aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-body-semibold text-text-primary">
                    研究二远程施测平台
                  </p>
                  <p className="truncate text-caption-1-regular text-text-secondary">
                    深圳大学心理系
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            {participant ? (
              <div className="hidden items-center gap-2 sm:flex">
                <span className="rounded-xl border border-separator-border bg-background-secondary-default px-3 py-1 text-body-2-medium text-text-primary tabular-nums">
                  {participant.code}
                </span>
                <Chip
                  variant="caption"
                  color={GROUP_CHIP_COLORS[participant.group]}
                >
                  {GROUP_SHORT_NAMES[participant.group]}
                </Chip>
                <Chip variant="caption" color="soft">
                  {participant.batchName}
                </Chip>
              </div>
            ) : null}

            {showLogout && participant ? (
              <Button
                variant="secondary"
                size="small"
                leadingIcon={RiLogoutBoxRLine}
                disabled={loggingOut}
                onClick={handleLogout}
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
