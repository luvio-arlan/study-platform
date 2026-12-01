"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  RiArrowLeftLine,
  RiArrowRightLine,
  RiErrorWarningFill,
  RiLockPasswordLine,
  RiShieldKeyholeLine,
} from "@remixicon/react";
import { ThemeToggle } from "@/components/application/theme/theme-toggle";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { SpinnerGlyph } from "@/components/base/spinner/spinner";
import { PageTransition } from "@/components/foundations/motion/page-transition";
import { SzuBrandLockup } from "@/components/study/szu-brand";

export function AdminLoginForm() {
  const router = useRouter();
  const [passcode, setPasscode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    router.prefetch("/admin");
  }, [router]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = passcode.trim();
    if (!trimmed) {
      setError("请输入管理端口令。");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ passcode: trimmed }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        error?: string;
      };

      if (!res.ok) {
        setError(
          res.status === 401
            ? payload.error || "管理端口令不正确，请核对后重试。"
            : payload.error || "登录失败，请稍后重试。",
        );
        setSubmitting(false);
        return;
      }

      router.push("/admin");
      router.refresh();
    } catch {
      setError("网络连接异常，无法连接至服务器。");
      setSubmitting(false);
    }
  };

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
              返回官网
            </Link>
            <ThemeToggle appearance="segmented" size="small" />
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-12 sm:px-6">
        <PageTransition variant="enter">
          <div className="rounded-3xl border border-separator-border bg-background-primary-default p-7 shadow-lg sm:p-9">
            <div className="mb-7 space-y-4">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-brand-szu-border bg-brand-szu-surface px-3.5 py-1 text-body-2-semibold text-brand-szu">
                <RiShieldKeyholeLine className="size-4 shrink-0" aria-hidden />
                <span>主试管理端</span>
              </div>

              <div className="space-y-1.5">
                <h1 className="text-title-1-semibold text-text-primary">
                  主试登录
                </h1>
                <p className="text-body-regular text-text-secondary">
                  请输入主试访问口令以进入远程施测管理控制台。
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              <Input
                type="password"
                aria-label="管理端口令"
                placeholder="请输入主试访问口令"
                value={passcode}
                onChange={(val) => {
                  setPasscode(val);
                  if (error) setError(null);
                }}
                leadingIcon={RiLockPasswordLine}
                isDisabled={submitting}
                isInvalid={Boolean(error)}
                fieldClassName="h-13 rounded-2xl px-4"
                inputClassName="text-headline-medium"
                autoComplete="current-password"
                autoFocus
              />

              {error ? (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-2xl border border-border-error-default bg-background-tertiary-error p-3.5"
                >
                  <RiErrorWarningFill
                    className="mt-0.5 size-5 shrink-0 text-text-error-primary"
                    aria-hidden
                  />
                  <p className="text-body-medium text-text-error-primary">
                    {error}
                  </p>
                </div>
              ) : null}

              <Button
                type="submit"
                variant="primary"
                disabled={submitting}
                trailingIcon={submitting ? undefined : RiArrowRightLine}
                className="h-12 w-full rounded-2xl text-headline-semibold"
              >
                {submitting ? (
                  <span className="inline-flex items-center gap-2">
                    <SpinnerGlyph size="sm" className="text-text-white" />
                    正在验证…
                  </span>
                ) : (
                  "进入管理控制台"
                )}
              </Button>
            </form>
          </div>
        </PageTransition>
      </main>
    </div>
  );
}
