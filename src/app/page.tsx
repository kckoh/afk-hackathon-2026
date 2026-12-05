"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { AppRole } from "../lib/types";
import { ROLE_HOME } from "../components/Navbar";
import { useRole } from "../components/RoleContext";

const STEPS = [
  {
    no: "01",
    title: "기획서 입력",
    body: "완성된 PRD를 붙여넣거나 .md/.txt 파일로 올리고, 기간·참여 팀원·계획 기조만 고르세요.",
  },
  {
    no: "02",
    title: "AI 분할 계획",
    body: "마일스톤 → 에픽 → 직무별 태스크로 자동 분해하고, 선후 의존성과 예상 공수·일정을 잡습니다.",
  },
  {
    no: "03",
    title: "최적 배정",
    body: "직무(40) + 기술 스택(35) + 잔여 가용시간(25) 점수로 담당자를 추천하고 사유를 보여줍니다.",
  },
  {
    no: "04",
    title: "검토 · 확정",
    body: "팀장이 담당자·공수·우선순위를 고치고, 과부하가 보이면 원클릭 리밸런싱 후 일괄 확정합니다.",
  },
];

const ROLE_CARDS: {
  role: AppRole;
  badge: string;
  title: string;
  points: string[];
  cta: string;
  accent: string;
}[] = [
  {
    role: "LEAD",
    badge: "팀장 · LEAD",
    title: "기획서를 계획으로 쪼개고 팀에 나눠주세요",
    points: [
      "기획서 → 계층형 업무 분해(WBS) 자동 생성",
      "팀원별 직무·스킬·워크로드 기반 자동 배정",
      "담당자·공수·우선순위 직접 수정 및 태스크 추가/삭제",
      "과부하·마감 초과 경고와 AI 리밸런싱",
    ],
    cta: "팀장으로 시작하기",
    accent: "from-indigo-600 to-violet-600",
  },
  {
    role: "MEMBER",
    badge: "팀원 · MEMBER",
    title: "내게 배정된 업무만 한눈에 확인하세요",
    points: [
      "여러 프로젝트에 걸친 내 할 일 모아보기",
      "배정 사유 · 일정 · 선행 업무 확인",
      "할 일 → 진행 중 → 검토 중 → 완료 상태 변경",
      "마감 임박·지연 업무 강조",
    ],
    cta: "팀원으로 시작하기",
    accent: "from-teal-600 to-emerald-600",
  },
];

export default function LandingPage() {
  const router = useRouter();
  const { setCurrentRole, geminiConfigured } = useRole();

  const start = (role: AppRole) => {
    setCurrentRole(role);
    router.push(ROLE_HOME[role]);
  };

  return (
    <div className="space-y-12 pb-10 sm:space-y-16">
      {/* 히어로 */}
      <section className="pt-4 text-center sm:pt-10">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
          <span className={`h-1.5 w-1.5 rounded-full ${geminiConfigured ? "bg-emerald-500" : "bg-amber-500"}`} />
          기획 기반 AI 업무 계획 &amp; 배정
        </span>
        <h1 className="mt-4 text-3xl font-extrabold leading-tight tracking-tight text-slate-900 sm:text-5xl">
          기획서 한 장으로
          <br />
          <span className="bg-gradient-to-r from-indigo-600 to-teal-500 bg-clip-text text-transparent">
            팀 전체의 실행 계획
          </span>
          을 만듭니다
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
          PlanFlow는 기획(PRD)이 끝난 직후, 팀장이 몇 시간씩 하던 업무 분해·담당자 배정·일정 산정을
          AI로 몇 초 만에 초안으로 만들어 줍니다. 팀장은 검토와 수정에만 집중하고, 팀원은 자기 업무만
          바로 확인합니다.
        </p>
        <div className="mx-auto mt-6 flex max-w-sm flex-col gap-2 sm:max-w-none sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={() => start("LEAD")}
            className="rounded-xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-indigo-700"
          >
            팀장으로 시작하기
          </button>
          <button
            type="button"
            onClick={() => start("MEMBER")}
            className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50"
          >
            팀원으로 내 업무 보기
          </button>
        </div>
      </section>

      {/* 문제 → 해결 */}
      <section className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-rose-100 bg-rose-50/60 p-5">
          <p className="text-xs font-bold text-rose-600">지금은</p>
          <p className="mt-2 text-sm leading-relaxed text-slate-700">
            기획서를 읽고 WBS로 쪼개고, 누가 무엇을 잘하는지·누가 바쁜지·무엇이 먼저인지 따져
            엑셀로 배정하는 데 팀장의 하루가 사라집니다.
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-5">
          <p className="text-xs font-bold text-emerald-700">PlanFlow와 함께라면</p>
          <p className="mt-2 text-sm leading-relaxed text-slate-700">
            AI가 의존성·공수·일정·담당자까지 포함된 초안을 만들고, 팀장은 사람만이 판단할 수 있는
            부분만 고쳐서 확정합니다.
          </p>
        </div>
      </section>

      {/* 동작 방식 */}
      <section>
        <h2 className="text-center text-xl font-bold text-slate-900 sm:text-2xl">이렇게 동작합니다</h2>
        <ol className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step) => (
            <li key={step.no} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <span className="text-xs font-extrabold text-indigo-500">STEP {step.no}</span>
              <h3 className="mt-1 text-base font-bold text-slate-900">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* 역할별 진입 */}
      <section>
        <h2 className="text-center text-xl font-bold text-slate-900 sm:text-2xl">역할을 골라 시작하세요</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {ROLE_CARDS.map((card) => (
            <div
              key={card.role}
              className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
            >
              <div className={`bg-gradient-to-r ${card.accent} px-5 py-4 text-white`}>
                <p className="text-xs font-bold opacity-90">{card.badge}</p>
                <h3 className="mt-1 text-lg font-bold leading-snug">{card.title}</h3>
              </div>
              <ul className="flex-1 space-y-2 px-5 py-4 text-sm text-slate-700">
                {card.points.map((p) => (
                  <li key={p} className="flex gap-2">
                    <span className="mt-0.5 text-emerald-500">✓</span>
                    <span>{p}</span>
                  </li>
                ))}
              </ul>
              <div className="px-5 pb-5">
                <button
                  type="button"
                  onClick={() => start(card.role)}
                  className={`w-full rounded-xl bg-gradient-to-r ${card.accent} py-3 text-sm font-bold text-white hover:opacity-90`}
                >
                  {card.cta}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <footer className="text-center text-xs text-slate-400">
        {geminiConfigured
          ? "Gemini AI 모드로 동작 중입니다."
          : "Gemini API 키 없이도 로컬 규칙 기반 엔진으로 동일하게 동작합니다."}{" "}
        · <Link href="/projects" className="underline">프로젝트 목록</Link>
      </footer>
    </div>
  );
}
