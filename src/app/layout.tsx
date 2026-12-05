import type { Metadata } from "next";
import React from "react";
import { Navbar } from "../components/Navbar";
import { RoleProvider } from "../components/RoleContext";
import "./globals.css";

export const metadata: Metadata = {
  title: "PlanFlow — 기획 기반 AI 업무 계획 및 배정 워크스페이스",
  description:
    "PRD 기획서를 계층형 WBS, 의존성 일정, 팀원별 최적 배정 및 3대 실행 뷰(칸반·타임라인·워크로드)로 자동 전환하는 한국어 AI 프로젝트 플래너",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body className="min-h-screen bg-slate-50 text-slate-900">
        <RoleProvider>
          <Navbar />
          <main className="mx-auto max-w-6xl px-4 py-5 sm:px-6 sm:py-8">
            {children}
          </main>
        </RoleProvider>
      </body>
    </html>
  );
}
