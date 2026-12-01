"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  RiArrowLeftLine,
  RiArrowRightLine,
  RiErrorWarningFill,
  RiLockPasswordLine,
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
      <header className="sticky top-0 z-30 border-b border-separator-border bg-background-primary-default/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            href="/"
            className="inline-flex min-w-0 items-center rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
          >
            <SzuBrandLockup variant="navbar" />
          </Link>

          <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
            <Link
              href="/"
              className="inline-flex h-9 items-center gap-1.5 rounded-2lg px-3 text-body-medium text-text-secondary outline-none transition-colors hover:bg-background-secondary-default hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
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
          <div className="rounded-2xl border border-separator-border bg-background-primary-default p-7 shadow-sm sm:p-8">
            <div className="mb-6 space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-separator-border bg-background-secondary-default px-3 py-1 text-caption-1-semibold text-text-secondary">
                <span
                  aria-hidden
                  className="size-1.5 shrink-0 rounded-full bg-brand-szu"
                />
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

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <Input
                type="password"
                label="管理端口令"
                placeholder="请输入主试访问口令"
                value={passcode}
                onChange={(val) => {
                  setPasscode(val);
                  if (error) setError(null);
                }}
                leadingIcon={RiLockPasswordLine}
                isDisabled={submitting}
                isInvalid={Boolean(error)}
                autoComplete="current-password"
                autoFocus
              />

              {error ? (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-2lg border border-border-error-default bg-background-tertiary-error px-3.5 py-2.5"
                >
                  <RiErrorWarningFill
                    className="mt-0.5 size-4 shrink-0 text-text-error-primary"
                    aria-hidden
                  />
                  <p className="text-body-2-medium text-text-error-primary">
                    {error}
                  </p>
                </div>
              ) : null}

              <Button
                type="submit"
                variant="primary"
                disabled={submitting}
                trailingIcon={submitting ? undefined : RiArrowRightLine}
                className="h-11 w-full rounded-2lg"
              >
                {submitting ? (
                  <span className="inline-flex items-center gap-2">
                    <SpinnerGlyph size="sm" className="text-current" />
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
