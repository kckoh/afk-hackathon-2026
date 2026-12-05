"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { PlanningMode } from "../lib/types";
import { useRole } from "./RoleContext";
import { SAMPLE_PRDS } from "./sample-prds";
import { ROLE_LABELS, apiFetch, todayISO } from "./ui-helpers";

export function NewProjectStudio() {
  const router = useRouter();
  const { members, existingActiveHours } = useRole();

  const [title, setTitle] = useState("");
  const [prdText, setPrdText] = useState("");
  const [startDate, setStartDate] = useState(todayISO(1));
  const [targetEndDate, setTargetEndDate] = useState(todayISO(22));
  const [planningMode, setPlanningMode] = useState<PlanningMode>("balanced");
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 팀원 목록이 로드되면 기본으로 전원 선택
  useEffect(() => {
    if (memberIds.length === 0 && members.length > 0) {
      setMemberIds(members.map((m) => m.id));
    }
  }, [members, memberIds.length]);

  const readFile = async (file: File | undefined) => {
    if (!file) return;
    if (!/\.(md|txt)$/i.test(file.name)) {
      setError("기획서 파일은 .md 또는 .txt 형식만 올릴 수 있습니다.");
      return;
    }
    const text = await file.text();
    setPrdText(text);
    if (!title) {
      const heading = text.match(/^#\s+(.+)$/m)?.[1];
      setTitle(heading?.trim() ?? file.name.replace(/\.(md|txt)$/i, ""));
    }
    setError(null);
  };

  const toggleMember = (id: string) =>
    setMemberIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title.trim()) return setError("프로젝트명을 입력해 주세요.");
    if (prdText.trim().length < 20) return setError("기획서 내용을 조금 더 자세히 입력해 주세요.");
    if (targetEndDate < startDate) return setError("목표 마감일은 시작일 이후여야 합니다.");
    if (memberIds.length === 0) return setError("참여 팀원을 한 명 이상 선택해 주세요.");

    setSubmitting(true);
    try {
      const data = await apiFetch<{ project: { id: string } }>("/api/projects", {
        method: "POST",
        body: JSON.stringify({ title, prdText, startDate, targetEndDate, memberIds, planningMode }),
      });
      router.push(`/projects/${data.project.id}/review`);
    } catch (err) {
      setError((err as Error).message);
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">새 기획 분석</h1>
        <p className="mt-1 text-sm text-slate-500">
          기획서를 넣으면 AI가 업무를 분할하고 팀원에게 배정한 계획 초안을 만듭니다.
        </p>
      </div>

      {/* 1. 기획서 */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">1. 기획서(PRD)</h2>
          <div className="flex flex-wrap gap-1.5">
            {SAMPLE_PRDS.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => {
                  setTitle(s.title);
                  setPrdText(s.text);
                }}
                className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
              >
                샘플: {s.label}
              </button>
            ))}
          </div>
        </div>

        <label className="mt-3 block text-xs font-semibold text-slate-600">
          프로젝트명
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="예: 사내 AI 회의록 요약 서비스 v1"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
          />
        </label>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void readFile(e.dataTransfer.files[0]);
          }}
          className={`mt-3 rounded-xl border-2 border-dashed p-1 transition ${
            dragging ? "border-indigo-400 bg-indigo-50" : "border-slate-200"
          }`}
        >
          <textarea
            value={prdText}
            onChange={(e) => setPrdText(e.target.value)}
            rows={10}
            placeholder={"기획서 내용을 붙여넣거나 .md/.txt 파일을 여기에 끌어다 놓으세요.\n\n# 개요\n## 주요 기능\n- ..."}
            className="w-full resize-y rounded-lg px-3 py-2 font-mono text-xs leading-relaxed outline-none"
          />
        </div>
        <label className="mt-2 inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-indigo-600">
          <input
            type="file"
            accept=".md,.txt,text/markdown,text/plain"
            className="hidden"
            onChange={(e) => void readFile(e.target.files?.[0])}
          />
          📄 파일에서 불러오기 (.md / .txt)
        </label>
      </section>

      {/* 2. 기간 · 기조 */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <h2 className="text-sm font-bold text-slate-900">2. 기간과 계획 기조</h2>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="text-xs font-semibold text-slate-600">
            시작일
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-sm"
            />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            목표 마감일
            <input
              type="date"
              value={targetEndDate}
              onChange={(e) => setTargetEndDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-sm"
            />
          </label>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {(
            [
              ["balanced", "균형 배정 우선", "팀원 부하를 고르게"],
              ["speed", "최단 일정 우선", "가장 잘하는 사람에게"],
            ] as [PlanningMode, string, string][]
          ).map(([mode, label, desc]) => (
            <button
              key={mode}
              type="button"
              onClick={() => setPlanningMode(mode)}
              className={`rounded-xl border p-3 text-left transition ${
                planningMode === mode
                  ? "border-indigo-500 bg-indigo-50 ring-1 ring-indigo-500"
                  : "border-slate-200 hover:border-slate-300"
              }`}
            >
              <span className="block text-sm font-bold text-slate-900">{label}</span>
              <span className="text-[11px] text-slate-500">{desc}</span>
            </button>
          ))}
        </div>
      </section>

      {/* 3. 참여 팀원 */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">3. 참여 팀원</h2>
          <span className="text-xs text-slate-500">{memberIds.length}명 선택</span>
        </div>
        {members.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">팀원 정보를 불러오는 중이거나 등록된 팀원이 없습니다.</p>
        ) : (
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {members.map((m) => {
              const used = existingActiveHours[m.id] ?? 0;
              const checked = memberIds.includes(m.id);
              return (
                <li key={m.id} className="min-w-0">
                  <label
                    className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 ${
                      checked ? "border-indigo-300 bg-indigo-50/50" : "border-slate-200"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleMember(m.id)}
                      className="h-4 w-4 accent-indigo-600"
                    />
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                      style={{ backgroundColor: m.avatarColor }}
                    >
                      {m.name.slice(0, 1)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-slate-900">
                        {m.name} <span className="text-xs font-normal text-slate-500">{ROLE_LABELS[m.role]}</span>
                      </span>
                      <span className="block truncate text-[11px] text-slate-500">
                        주 {m.weeklyCapacityHours}h · 기존 배정 {used}h · {m.skills.slice(0, 3).join(", ")}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {error && (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>
      )}

      <div className="sticky bottom-3 z-10">
        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-xl bg-indigo-600 py-3.5 text-sm font-bold text-white shadow-lg hover:bg-indigo-700 disabled:opacity-60"
        >
          {submitting ? "AI가 기획서를 분석하고 배정하는 중..." : "AI로 분할 계획 · 배정 초안 만들기"}
        </button>
      </div>
    </form>
  );
}
