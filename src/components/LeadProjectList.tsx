"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { GenerationMode, ProjectStatus } from "../lib/types";
import { useRole } from "./RoleContext";
import { SAMPLE_PRDS, type SamplePrd } from "./sample-prds";
import { PROJECT_STATUS_LABELS, apiFetch, formatShortDate, todayISO } from "./ui-helpers";

interface ProjectSummary {
  id: string;
  title: string;
  status: ProjectStatus;
  generationMode: GenerationMode;
  startDate: string;
  targetEndDate: string;
  expectedEndDate: string | null;
  taskCount: number;
  doneCount: number;
  unassignedCount: number;
  totalEstimatedHours: number;
  progressPercent: number;
}

const STATUS_BADGE: Record<ProjectStatus, string> = {
  DRAFT: "bg-amber-100 text-amber-800",
  ACTIVE: "bg-emerald-100 text-emerald-700",
  ARCHIVED: "bg-slate-100 text-slate-500",
};

export function LeadProjectList() {
  const router = useRouter();
  const { members, refreshContext } = useRole();
  const [creatingSample, setCreatingSample] = useState<string | null>(null);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{ projects: ProjectSummary[] }>("/api/projects");
      setProjects(data.projects ?? []);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const resetDemo = async () => {
    setResetting(true);
    setError(null);
    try {
      await apiFetch("/api/demo/reset", { method: "POST" });
      await Promise.all([load(), refreshContext()]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setResetting(false);
    }
  };

  // 샘플 기획서로 초안 프로젝트를 바로 만들어 검토 화면으로 이동
  const startWithSample = async (sample: SamplePrd) => {
    setCreatingSample(sample.label);
    setError(null);
    try {
      const data = await apiFetch<{ project: { id: string } }>("/api/projects", {
        method: "POST",
        body: JSON.stringify({
          title: sample.title,
          prdText: sample.text,
          startDate: todayISO(1),
          targetEndDate: todayISO(22),
          memberIds: members.map((m) => m.id),
          planningMode: "balanced",
        }),
      });
      router.push(`/projects/${data.project.id}/review`);
    } catch (e) {
      setError((e as Error).message);
      setCreatingSample(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">프로젝트</h1>
          <p className="mt-1 text-sm text-slate-500">
            기획서를 분석해 만든 계획 초안을 검토·수정하고 팀원에게 확정 배정하세요.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={resetDemo}
            disabled={resetting}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {resetting ? "복원 중..." : "데모 데이터 복원"}
          </button>
          <Link
            href="/projects/new"
            className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-bold text-white hover:bg-indigo-700"
          >
            + 새 기획 분석
          </Link>
        </div>
      </div>

      {error && (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>
      )}

      {/* 샘플 기획서로 바로 체험 */}
      <section className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50 to-violet-50 p-4">
        <h2 className="text-sm font-bold text-slate-900">샘플 기획서로 바로 체험하기</h2>
        <p className="mt-1 text-xs text-slate-600">
          버튼 한 번으로 AI가 샘플 기획서를 분할·배정한 초안을 만들고 검토 화면으로 이동합니다.
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {SAMPLE_PRDS.map((sample) => (
            <button
              key={sample.label}
              type="button"
              onClick={() => void startWithSample(sample)}
              disabled={creatingSample !== null || members.length === 0}
              className="rounded-xl border border-indigo-200 bg-white px-3 py-3 text-left transition hover:border-indigo-400 disabled:opacity-50"
            >
              <span className="block text-sm font-bold text-indigo-700">
                {creatingSample === sample.label ? "AI가 분석하는 중..." : `📄 ${sample.label}`}
              </span>
              <span className="mt-0.5 block text-[11px] text-slate-500">
                전체 팀원 {members.length}명 · 3주 일정 · 균형 배정
              </span>
            </button>
          ))}
        </div>
      </section>

      {loading ? (
        <p className="py-10 text-center text-sm text-slate-400">프로젝트를 불러오는 중...</p>
      ) : projects.length === 0 && !error ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-sm text-slate-600">아직 프로젝트가 없습니다.</p>
          <Link
            href="/projects/new"
            className="mt-4 inline-block rounded-lg bg-indigo-600 px-4 py-2 text-sm font-bold text-white"
          >
            첫 기획서 분석하기
          </Link>
        </div>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {projects.map((p) => (
            <li key={p.id}>
              <Link
                href={`/projects/${p.id}/review`}
                className="block rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300 hover:shadow"
              >
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-base font-bold text-slate-900">{p.title}</h2>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${STATUS_BADGE[p.status]}`}>
                    {PROJECT_STATUS_LABELS[p.status]}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {formatShortDate(p.startDate)} ~ {formatShortDate(p.targetEndDate)} ·{" "}
                  {p.generationMode === "GEMINI" ? "Gemini 생성" : "로컬 엔진 생성"}
                </p>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                  <span>태스크 {p.taskCount}개</span>
                  <span>총 {p.totalEstimatedHours}h</span>
                  {p.unassignedCount > 0 && (
                    <span className="font-semibold text-rose-600">미배정 {p.unassignedCount}건</span>
                  )}
                </div>
                <div className="mt-3">
                  <div className="flex justify-between text-[11px] text-slate-500">
                    <span>완료 진행률</span>
                    <span>{p.progressPercent}%</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-slate-100">
                    <div
                      className="h-1.5 rounded-full bg-indigo-500"
                      style={{ width: `${p.progressPercent}%` }}
                    />
                  </div>
                </div>
                <p className="mt-3 text-xs font-semibold text-indigo-600">
                  {p.status === "DRAFT" ? "초안 검토 · 배정 수정 →" : "배정 현황 보기 · 수정 →"}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
