"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  RiArrowLeftLine,
  RiArrowRightLine,
  RiCheckboxCircleFill,
  RiErrorWarningFill,
  RiKey2Line,
  RiLogoutBoxRLine,
  RiShieldUserLine,
} from "@remixicon/react";
import { ThemeToggle } from "@/components/application/theme/theme-toggle";
import { Chip } from "@/components/base/badges/chip";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { SpinnerGlyph } from "@/components/base/spinner/spinner";
import { toast } from "@/components/base/toast/toast";
import { PageTransition } from "@/components/foundations/motion/page-transition";
import { SzuBrandLockup } from "@/components/study/szu-brand";
import {
  GROUP_CHIP_COLORS,
  GROUP_SHORT_NAMES,
  type ParticipantIdentity,
} from "@/components/study/types";
import { cx } from "@/utils/cx";

interface LoginErrorState {
  status: number;
  title: string;
  message: string;
}

export interface ParticipantLoginCardProps {
  initialParticipant?: ParticipantIdentity | null;
  autoFocus?: boolean;
  onSuccess?: () => void;
  className?: string;
}

export function ParticipantLoginCard({
  initialParticipant = null,
  autoFocus = false,
  onSuccess,
  className,
}: ParticipantLoginCardProps) {
  const router = useRouter();
  const [activeParticipant, setActiveParticipant] =
    useState<ParticipantIdentity | null>(initialParticipant);
  const [switchingAccount, setSwitchingAccount] = useState(false);
  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<LoginErrorState | null>(null);

  useEffect(() => {
    router.prefetch("/progress");
  }, [router]);

  const handleSwitchAccount = async () => {
    if (switchingAccount) return;
    setSwitchingAccount(true);
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        cache: "no-store",
      });
      setActiveParticipant(null);
      setCode("");
      setError(null);
      router.refresh();
    } catch {
      toast.error("释放当前会话失败", {
        description: "请检查网络后重试。",
      });
    } finally {
      setSwitchingAccount(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) {
      setError({
        status: 400,
        title: "请输入被试编号",
        message: "请填写主试分配给您的专属研究编号（例如 G1-001）。",
      });
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ code: trimmed }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        error?: string;
      };

      if (!res.ok) {
        if (res.status === 409) {
          setError({
            status: 409,
            title: "该编号正在其他设备使用中",
            message:
              payload.error ||
              "该编号正在其他设备登录使用中，如需切换设备请联系主试在管理端释放会话。",
          });
        } else if (res.status === 401) {
          setError({
            status: 401,
            title: "编号无效或未启用",
            message:
              payload.error ||
              "未找到该被试编号，或该编号当前处于停用状态，请核对后重试或联系主试。",
          });
        } else {
          setError({
            status: res.status,
            title: "无法进入平台",
            message: payload.error || "服务暂不可用，请稍后重试或联系主试。",
          });
        }
        setSubmitting(false);
        return;
      }

      if (onSuccess) {
        onSuccess();
      } else {
        router.push("/progress");
        router.refresh();
      }
    } catch {
      setError({
        status: 0,
        title: "网络连接异常",
        message: "无法连接到施测服务器，请检查网络状态后重试。",
      });
      setSubmitting(false);
    }
  };

  if (activeParticipant) {
    return (
      <div
        className={cx(
          "rounded-3xl border border-separator-border bg-background-primary-default p-7 shadow-lg sm:p-9",
          className,
        )}
      >
        <div className="flex items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-status-lime-background text-status-lime-text">
            <RiCheckboxCircleFill className="size-6" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-body-medium text-text-secondary">当前已登录</p>
            <h2 className="truncate text-title-2-semibold text-text-primary tabular-nums">
              {activeParticipant.code}
            </h2>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2 rounded-2xl border border-separator-border bg-background-secondary-default px-4 py-3.5">
          <Chip
            variant="subtle"
            color={GROUP_CHIP_COLORS[activeParticipant.group]}
          >
            {GROUP_SHORT_NAMES[activeParticipant.group]}
          </Chip>
          <span className="text-body-medium text-text-secondary">
            {activeParticipant.batchName}
          </span>
        </div>

        <div className="mt-6 space-y-3">
          <Button
            variant="primary"
            trailingIcon={RiArrowRightLine}
            onClick={() => router.push("/progress")}
            className="h-13 w-full rounded-2xl text-headline-semibold"
          >
            继续当前施测
          </Button>
          <Button
            variant="secondary"
            leadingIcon={RiLogoutBoxRLine}
            disabled={switchingAccount}
            onClick={() => void handleSwitchAccount()}
            className="h-11 w-full rounded-2xl text-body-medium"
          >
            {switchingAccount ? "正在释放当前会话…" : "切换其他编号"}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cx(
        "rounded-3xl border border-separator-border bg-background-primary-default p-7 shadow-lg sm:p-9",
        className,
      )}
    >
      <div className="mb-7 space-y-1.5">
        <h2 className="text-title-1-semibold text-text-primary">被试登录</h2>
        <p className="text-body-regular text-text-secondary">
          请输入主试分配给您的专属研究编号。
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <Input
          aria-label="被试编号"
          placeholder="输入专属编号，如 G1-001"
          value={code}
          onChange={(value) => {
            setCode(value);
            if (error) setError(null);
          }}
          leadingIcon={RiKey2Line}
          isDisabled={submitting}
          isInvalid={Boolean(error)}
          fieldClassName="h-14 rounded-2xl px-4"
          inputClassName="text-title-3-semibold tracking-wider uppercase"
          autoComplete="off"
          autoFocus={autoFocus}
        />

        {error ? (
          <div
            role="alert"
            className={cx(
              "flex items-start gap-3 rounded-2xl border p-4",
              error.status === 409
                ? "border-border-error-default bg-notification-error-background"
                : "border-border-error-default bg-background-tertiary-error",
            )}
          >
            <RiErrorWarningFill
              className="mt-0.5 size-5 shrink-0 text-text-error-primary"
              aria-hidden
            />
            <div className="min-w-0 space-y-1">
              <p className="text-body-semibold text-text-error-primary">
                {error.title}
              </p>
              <p className="text-body-regular text-text-primary">
                {error.message}
              </p>
            </div>
          </div>
        ) : null}

        <Button
          type="submit"
          variant="primary"
          disabled={submitting}
          trailingIcon={submitting ? undefined : RiArrowRightLine}
          className="h-13 w-full rounded-2xl text-headline-semibold"
        >
          {submitting ? (
            <span className="inline-flex items-center gap-2">
              <SpinnerGlyph size="sm" className="text-text-white" />
              正在进入平台…
            </span>
          ) : (
            "进入施测平台"
          )}
        </Button>
      </form>
    </div>
  );
}

export interface ParticipantLoginFormProps {
  initialParticipant?: ParticipantIdentity | null;
}

export function ParticipantLoginForm({
  initialParticipant = null,
}: ParticipantLoginFormProps) {
  return (
    <div className="flex min-h-screen flex-col bg-background-full text-text-primary">
      <header className="sticky top-0 z-30 border-b border-separator-border bg-background-primary-default/85 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link
            href="/"
            className="inline-flex min-w-0 items-center rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
          >
            <SzuBrandLockup variant="navbar" />
          </Link>

          <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
            <Link
              href="/"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-body-medium text-text-secondary transition-colors hover:bg-background-secondary-default hover:text-text-primary"
            >
              <RiArrowLeftLine className="size-4" aria-hidden />
              返回首页
            </Link>
            <ThemeToggle appearance="segmented" size="small" />
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-12 sm:px-6">
        <PageTransition variant="enter">
          <ParticipantLoginCard
            initialParticipant={initialParticipant}
            autoFocus
          />
        </PageTransition>
      </main>

      <footer className="border-t border-separator-border bg-background-primary-default/60">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-6 sm:px-6">
          <SzuBrandLockup variant="footer" />
          <Link
            href="/admin/login"
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-body-medium text-text-secondary transition-colors hover:bg-background-secondary-default hover:text-text-primary"
          >
            <RiShieldUserLine className="size-4" aria-hidden />
            主试管理端
          </Link>
        </div>
      </footer>
    </div>
  );
}

export default ParticipantLoginForm;
