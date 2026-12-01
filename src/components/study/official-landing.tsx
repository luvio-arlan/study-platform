"use client";

import Link from "next/link";
import {
  RiArrowRightLine,
  RiCalendarCheckLine,
  RiCloudLine,
  RiFileList3Line,
  RiGuideLine,
  RiHeartPulseLine,
  RiLockPasswordLine,
  RiShieldUserLine,
  RiSurveyLine,
} from "@remixicon/react";
import { ThemeToggle } from "@/components/application/theme/theme-toggle";
import { ButtonLink } from "@/components/base/buttons/button";
import { PageTransition } from "@/components/foundations/motion/page-transition";
import { ParticipantLoginCard } from "@/components/study/participant-login-form";
import { SzuBrandLockup } from "@/components/study/szu-brand";
import type { ParticipantIdentity } from "@/components/study/types";

const STUDY_STAGES = [
  { step: "01", title: "基线测量", icon: RiFileList3Line },
  { step: "02", title: "阶段干预", icon: RiHeartPulseLine },
  { step: "03", title: "后测评估", icon: RiSurveyLine },
  { step: "04", title: "随访追踪", icon: RiCalendarCheckLine },
] as const;

const PILLARS = [
  {
    title: "顺序引导",
    description: "各阶段量表与干预任务按既定流程自动解锁，一步步清晰推进。",
    icon: RiGuideLine,
  },
  {
    title: "自动存档",
    description: "作答进度实时保存并记录准确时间节点，安心完成每节测量。",
    icon: RiCloudLine,
  },
  {
    title: "匿名保密",
    description: "全程仅使用专属研究编号登录，严格遵循心理学研究伦理规范。",
    icon: RiLockPasswordLine,
  },
] as const;

export interface OfficialLandingProps {
  initialParticipant?: ParticipantIdentity | null;
}

export function OfficialLanding({
  initialParticipant = null,
}: OfficialLandingProps) {
  const loginHref = initialParticipant ? "/progress" : "/login";
  const loginCtaLabel = initialParticipant ? "继续施测" : "被试登录";

  return (
    <div className="flex min-h-screen flex-col bg-background-full text-text-primary">
      {/* Sticky Official Navbar */}
      <header className="sticky top-0 z-[var(--z-header)] border-b border-separator-border bg-background-primary-default/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            href="/"
            className="inline-flex min-w-0 items-center rounded-2lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
          >
            <SzuBrandLockup variant="navbar" />
          </Link>

          <nav
            aria-label="主导航"
            className="flex shrink-0 items-center gap-2 sm:gap-2.5"
          >
            <ThemeToggle appearance="segmented" size="small" />
            <Link
              href="/admin/login"
              className="hidden h-9 items-center gap-1.5 rounded-2lg px-3 text-body-medium text-text-secondary outline-none transition-colors hover:bg-background-secondary-default hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring sm:inline-flex"
            >
              <RiShieldUserLine className="size-4" aria-hidden />
              主试端
            </Link>
            <ButtonLink
              href={loginHref}
              variant="primary"
              size="medium"
              trailingIcon={RiArrowRightLine}
              className="px-3.5"
            >
              {loginCtaLabel}
            </ButtonLink>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <PageTransition variant="enter">
          {/* Above-the-fold Hero */}
          <section className="relative border-b border-separator-border">
            <div className="mx-auto grid w-full max-w-6xl items-center gap-12 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-12 lg:gap-12 lg:py-24">
              {/* Left Narrative Column */}
              <div className="space-y-8 lg:col-span-7">
                <div className="inline-flex items-center gap-2 rounded-full border border-separator-border bg-background-primary-default px-3.5 py-1 text-caption-1-semibold text-text-secondary shadow-2xs">
                  <span
                    aria-hidden
                    className="size-1.5 shrink-0 rounded-full bg-brand-szu"
                  />
                  <span>深圳大学心理学院 · 心理研究二</span>
                </div>

                <div className="space-y-4">
                  <h1 className="text-display-4-semibold tracking-tight text-text-primary sm:text-display-3-semibold">
                    远程心理测量与干预平台
                  </h1>
                  <p className="max-w-xl text-title-3-regular text-text-secondary">
                    输入主试分配的专属编号，按系统引导依次完成测量与干预。
                  </p>
                </div>

                {/* 4-Stage Visual Process Strip */}
                <div
                  aria-label="研究流程"
                  className="grid grid-cols-2 gap-3 pt-2 sm:grid-cols-4"
                >
                  {STUDY_STAGES.map(({ step, title, icon: Icon }) => (
                    <div
                      key={step}
                      className="flex flex-col gap-3 rounded-2xl border border-separator-border bg-background-primary-default p-4 shadow-2xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="flex size-9 items-center justify-center rounded-xl border border-separator-border bg-background-secondary-default text-foreground-icon-primary">
                          <Icon className="size-4.5" aria-hidden />
                        </span>
                        <span className="text-caption-1-semibold text-text-tertiary tabular-nums">
                          {step}
                        </span>
                      </div>
                      <p className="text-body-semibold text-text-primary">
                        {title}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Right Elevated Login Card */}
              <div className="lg:col-span-5">
                <ParticipantLoginCard initialParticipant={initialParticipant} />
              </div>
            </div>
          </section>

          {/* 3-Pillar Official Strip */}
          <section className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
            <div className="grid gap-5 md:grid-cols-3">
              {PILLARS.map(({ title, description, icon: Icon }) => (
                <div
                  key={title}
                  className="flex flex-col gap-3 rounded-2xl border border-separator-border bg-background-primary-default p-6 shadow-2xs sm:p-7"
                >
                  <span className="flex size-10 items-center justify-center rounded-xl border border-separator-border bg-background-secondary-default text-foreground-icon-primary">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <h2 className="text-headline-semibold text-text-primary">
                    {title}
                  </h2>
                  <p className="text-body-regular leading-relaxed text-text-secondary">
                    {description}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </PageTransition>
      </main>

      {/* Minimal Official Footer */}
      <footer className="border-t border-separator-border bg-background-primary-default">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-7 sm:px-6">
          <SzuBrandLockup variant="footer" />
          <Link
            href="/admin/login"
            className="inline-flex h-9 items-center gap-1.5 rounded-2lg px-3 text-body-medium text-text-secondary outline-none transition-colors hover:bg-background-secondary-default hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
          >
            <RiShieldUserLine className="size-4" aria-hidden />
            主试管理端
          </Link>
        </div>
      </footer>
    </div>
  );
}
