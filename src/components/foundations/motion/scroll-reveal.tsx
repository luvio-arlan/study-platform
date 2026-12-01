"use client";

import { useRef, type ReactNode } from "react";
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";
import { cx } from "@/utils/cx";

/**
 * Long-tail silk ease-out (exponential settle): zero abrupt stop,
 * feels weightless and fluid alongside Lenis inertia scrolling.
 */
export const EDITORIAL_EASE = [0.16, 1, 0.3, 1] as const;

export const VIEWPORT_SILK = {
  once: true,
  amount: 0.06,
  margin: "0px 0px -40px 0px",
} as const;

interface ScrollRevealProps {
  children: ReactNode;
  className?: string;
  /** Subtle vertical travel in px (kept gentle to avoid mechanical jumps). */
  y?: number;
  /** Gentle scale-in (e.g. 0.985). */
  scale?: number;
  /** Delay in seconds. */
  delay?: number;
  /** Duration in seconds. */
  duration?: number;
}

export function ScrollReveal({
  children,
  className,
  y = 18,
  scale = 1,
  delay = 0,
  duration = 0.95,
}: ScrollRevealProps) {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y, scale }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={VIEWPORT_SILK}
      transition={{
        duration,
        delay,
        ease: EDITORIAL_EASE,
      }}
      className={cx("will-change-transform", className)}
    >
      {children}
    </motion.div>
  );
}

interface ScrollHairlineProps {
  className?: string;
  delay?: number;
}

/**
 * Editorial hairline rule that glides smoothly from start to end on scroll.
 */
export function ScrollHairline({ className, delay = 0.1 }: ScrollHairlineProps) {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return <div aria-hidden className={cx("h-px bg-separator-border", className)} />;
  }

  return (
    <motion.div
      aria-hidden
      initial={{ scaleX: 0, opacity: 0 }}
      whileInView={{ scaleX: 1, opacity: 1 }}
      viewport={VIEWPORT_SILK}
      transition={{
        duration: 1.15,
        delay,
        ease: EDITORIAL_EASE,
      }}
      className={cx("h-px origin-left bg-separator-border rtl:origin-right", className)}
    />
  );
}

interface ParallaxFrameProps {
  children: ReactNode;
  className?: string;
  /** Percent range of vertical drift inside the clipped frame (default 7%). */
  rangePercent?: number;
}

/**
 * Continuous scroll-scrubbed parallax window for gallery artwork.
 * As the user scrolls, the artwork glides smoothly inside its frame with
 * spring-damped inertia instead of firing a one-off trigger.
 */
export function ParallaxFrame({
  children,
  className,
  rangePercent = 7,
}: ParallaxFrameProps) {
  const prefersReducedMotion = useReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start end", "end start"],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 110,
    damping: 26,
    mass: 0.35,
  });

  const y = useTransform(
    smoothProgress,
    [0, 1],
    [`-${rangePercent}%`, `${rangePercent}%`],
  );

  return (
    <div ref={containerRef} className={cx("relative overflow-hidden", className)}>
      <motion.div
        style={prefersReducedMotion ? undefined : { y }}
        className="absolute inset-0 scale-[1.15] will-change-transform"
      >
        {children}
      </motion.div>
    </div>
  );
}

interface ParallaxShiftProps {
  children: ReactNode;
  className?: string;
  /** Vertical drift in px across viewport travel (e.g. [-14, 14]). */
  rangePx?: readonly [number, number];
}

/**
 * Subtle continuous vertical parallax depth for editorial columns/blocks.
 */
export function ParallaxShift({
  children,
  className,
  rangePx = [-12, 12],
}: ParallaxShiftProps) {
  const prefersReducedMotion = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);

  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 100,
    damping: 28,
    mass: 0.4,
  });

  const y = useTransform(smoothProgress, [0, 1], [rangePx[0], rangePx[1]]);

  return (
    <div ref={ref} className={className}>
      <motion.div
        style={prefersReducedMotion ? undefined : { y }}
        className="h-full will-change-transform"
      >
        {children}
      </motion.div>
    </div>
  );
}
