"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  RiArrowRightLine,
  RiBookOpenLine,
  RiErrorWarningFill,
  RiKey2Line,
  RiShieldUserLine,
} from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { SpinnerGlyph } from "@/components/base/spinner/spinner";
import { PageTransition } from "@/components/foundations/motion/page-transition";
import { cx } from "@/utils/cx";

interface LoginErrorState {
  status: number;
  title: string;
  message: string;
}

export function ParticipantLoginForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<LoginErrorState | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) {
      setError({
        status: 400,
        title: "请输入被试编号",
        message: "请填写主试分配给您的专属研究编号（例如 G1-P01 或 G1-001）。",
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

      router.push("/progress");
      router.refresh();
    } catch {
      setError({
        status: 0,
        title: "网络连接异常",
        message: "无法连接到施测服务器，请检查网络状态后重试。",
      });
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-between bg-background-full px-4 py-10 sm:px-6">
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center">
        <PageTransition variant="enter">
          <div className="rounded-3xl border border-separator-border bg-background-primary-default p-7 shadow-sm sm:p-10">
            <div className="mb-8 flex flex-col items-start gap-4">
              <div className="flex size-12 items-center justify-center rounded-2xl border border-border-button-default bg-background-secondary-default text-text-primary">
                <RiBookOpenLine className="size-6" aria-hidden />
              </div>

              <div className="space-y-2">
                <p className="text-caption-1-medium text-text-secondary">
                  深圳大学心理系 · 硕士研究课题
                </p>
                <h1 className="text-title-1-semibold text-text-primary">
                  研究二远程施测平台
                </h1>
                <p className="text-body-regular text-text-secondary leading-relaxed">
                  欢迎参与本研究。请输入主试分配给您的专属研究编号进入施测流程，请在同一台电脑上使用 Chrome 或 Edge 浏览器依次完成各阶段任务。
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              <Input
                label="被试编号"
                placeholder="例如：G1-P01 或 G1-001"
                value={code}
                onChange={(value) => {
                  setCode(value);
                  if (error) setError(null);
                }}
                leadingIcon={RiKey2Line}
                isDisabled={submitting}
                isInvalid={Boolean(error)}
                hint="不区分大小写，系统将自动识别您的组别与施测批次。"
                fieldClassName="h-12 rounded-2xl px-3.5"
                inputClassName="text-headline-medium tracking-wide uppercase"
                autoComplete="off"
                autoFocus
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
                className="h-12 w-full rounded-2xl text-headline-medium"
              >
                {submitting ? (
                  <span className="inline-flex items-center gap-2">
                    <SpinnerGlyph size="sm" className="text-text-white" />
                    正在验证编号…
                  </span>
                ) : (
                  "进入施测平台"
                )}
              </Button>
            </form>

            <div className="mt-7 rounded-2xl border border-separator-border bg-background-secondary-default px-4 py-3.5">
              <p className="text-caption-1-medium text-text-primary">
                施测须知
              </p>
              <ul className="mt-1.5 space-y-1 text-caption-1-regular text-text-secondary">
                <li>• 所有问卷与干预步骤按顺序依次解锁，提交后不可修改。</li>
                <li>• 为保证数据严谨性，同一编号同一时间仅允许在一台设备上登录。</li>
                <li>• 如中途遇到问题或需更换设备，请随时联系主试协助处理。</li>
              </ul>
            </div>
          </div>
        </PageTransition>
      </div>

      <footer className="mx-auto mt-8 flex w-full max-w-lg flex-wrap items-center justify-between gap-3 px-2 text-caption-1-regular text-text-tertiary">
        <span>深圳大学心理系 · 研究二数据采集系统</span>
        <Link
          href="/admin/login"
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-caption-1-medium text-text-secondary transition-colors hover:bg-background-secondary-default hover:text-text-primary"
        >
          <RiShieldUserLine className="size-3.5" aria-hidden />
          主试管理端入口
        </Link>
      </footer>
    </div>
  );
}
