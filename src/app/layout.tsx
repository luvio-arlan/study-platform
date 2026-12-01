import type { Metadata } from "next";
import { Inter, Noto_Sans_SC } from "next/font/google";
import type { ReactNode } from "react";
import { Toaster } from "@/components/base/toast/toast";
import { DirectionProvider } from "@/components/foundations/direction/direction";
import { GlobalMotionProvider } from "@/components/foundations/motion/page-transition";
import { cx } from "@/utils/cx";
import "@/styles/globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const notoSansSc = Noto_Sans_SC({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-noto-sans-sc",
  display: "swap",
});

export const metadata: Metadata = {
  title: "研究二远程施测平台 · 深圳大学心理系",
  description: "深圳大学心理系硕士研究课题（研究二）远程心理测量与干预施测平台",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="zh-CN"
      className={cx(inter.variable, notoSansSc.variable)}
      suppressHydrationWarning
    >
      <body className="min-h-screen bg-background-full text-text-primary antialiased [font-family:var(--font-inter),var(--font-noto-sans-sc),ui-sans-serif,system-ui,sans-serif]">
        <DirectionProvider locale="zh-CN">
          <GlobalMotionProvider>
            {children}
            <Toaster position="top-center" closeLabel="关闭提示" />
          </GlobalMotionProvider>
        </DirectionProvider>
      </body>
    </html>
  );
}
