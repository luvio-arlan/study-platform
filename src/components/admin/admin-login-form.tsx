"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  RiArrowLeftLine,
  RiArrowRightLine,
  RiErrorWarningFill,
  RiLockPasswordLine,
  RiShieldKeyholeLine,
} from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { SpinnerGlyph } from "@/components/base/spinner/spinner";
import { PageTransition } from "@/components/foundations/motion/page-transition";

export function AdminLoginForm() {
  const router = useRouter();
  const [passcode, setPasscode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    <div className="flex min-h-screen flex-col justify-between bg-background-full px-4 py-10 sm:px-6">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center">
        <PageTransition variant="enter">
          <div className="rounded-3xl border border-separator-border bg-background-primary-default p-7 shadow-sm sm:p-9">
            <div className="mb-7 space-y-3">
              <span className="flex size-12 items-center justify-center rounded-2xl border border-border-button-default bg-background-secondary-default text-text-primary">
                <RiShieldKeyholeLine className="size-6" aria-hidden />
              </span>
              <div className="space-y-1.5">
                <p className="text-caption-1-medium text-text-secondary">
                  深圳大学心理系 · 研究二远程施测平台
                </p>
                <h1 className="text-title-1-semibold text-text-primary">
                  主试管理端登录
                </h1>
                <p className="text-body-regular text-text-secondary">
                  仅限课题主试使用。登录后可查看被试实时进度、监测时序异常、管理编号批次及导出数据。
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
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
                fieldClassName="h-12 rounded-2xl px-3.5"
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
                className="h-12 w-full rounded-2xl text-headline-medium"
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

            <div className="mt-6 border-t border-separator-border pt-5">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 text-body-medium text-text-secondary transition-colors hover:text-text-primary"
              >
                <RiArrowLeftLine className="size-4" aria-hidden />
                返回被试登录页
              </Link>
            </div>
          </div>
        </PageTransition>
      </div>
    </div>
  );
}
