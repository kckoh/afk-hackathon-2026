"use client";

import React, { useState } from "react";
import type { MemberDTO, RebalancePreview } from "../lib/types";
import { formatShortDate } from "./ui-helpers";

interface Props {
  preview: RebalancePreview;
  members: MemberDTO[];
  applying: boolean;
  onApply: (proposalIds: string[]) => void;
  onClose: () => void;
}

export function RebalanceModal({ preview, members, applying, onApply, onClose }: Props) {
  const [selected, setSelected] = useState<string[]>(preview.proposals.map((p) => p.id));
  const nameOf = (id: string | null) =>
    id ? (members.find((m) => m.id === id)?.name ?? "알 수 없음") : "미배정";

  const toggle = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="AI 리밸런싱 제안"
        className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-t-2xl bg-white shadow-xl sm:rounded-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">AI 리밸런싱 제안</h2>
            <p className="text-xs text-slate-500">
              최대 부하율 {Math.round(preview.beforePeakUtilization)}% →{" "}
              <span className="font-bold text-emerald-600">{Math.round(preview.afterPeakUtilization)}%</span>
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="닫기" className="text-xl text-slate-400">
            ×
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* 팀원별 Before / After */}
          <section>
            <h3 className="text-xs font-bold text-slate-700">팀원별 배정 공수 (Before → After)</h3>
            <ul className="mt-2 space-y-2">
              {preview.memberMetrics.map((m) => {
                const cap = Math.max(1, m.capacityHours);
                const before = Math.round((m.beforeHours / cap) * 100);
                const after = Math.round((m.afterHours / cap) * 100);
                return (
                  <li key={m.memberId} className="text-xs">
                    <div className="flex justify-between">
                      <span className="font-semibold text-slate-800">{nameOf(m.memberId)}</span>
                      <span className="text-slate-500">
                        {m.beforeHours}h → <b className={after > 100 ? "text-rose-600" : "text-slate-900"}>{m.afterHours}h</b>{" "}
                        / {m.capacityHours}h
                      </span>
                    </div>
                    <div className="relative mt-1 h-2 rounded-full bg-slate-100">
                      <div
                        className="absolute h-2 rounded-full bg-slate-300"
                        style={{ width: `${Math.min(100, before)}%` }}
                      />
                      <div
                        className={`absolute h-2 rounded-full ${after > 100 ? "bg-rose-500" : "bg-emerald-500"}`}
                        style={{ width: `${Math.min(100, after)}%`, opacity: 0.85 }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* 제안 목록 */}
          <section>
            <h3 className="text-xs font-bold text-slate-700">제안 {preview.proposals.length}건</h3>
            {preview.proposals.length === 0 ? (
              <p className="mt-2 rounded-lg bg-emerald-50 p-3 text-xs text-emerald-700">
                현재 배정에 과부하나 충돌이 없어 조정할 항목이 없습니다.
              </p>
            ) : (
              <ul className="mt-2 space-y-2">
                {preview.proposals.map((p) => (
                  <li key={p.id}>
                    <label className="flex gap-3 rounded-xl border border-slate-200 p-3 text-xs">
                      <input
                        type="checkbox"
                        checked={selected.includes(p.id)}
                        onChange={() => toggle(p.id)}
                        className="mt-0.5 h-4 w-4 accent-indigo-600"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              p.type === "REASSIGN" ? "bg-indigo-100 text-indigo-700" : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {p.type === "REASSIGN" ? "재배정" : "일정 순연"}
                          </span>
                          <span className="font-semibold text-slate-900">{p.taskTitle}</span>
                        </span>
                        <span className="mt-1 block text-slate-600">
                          {p.type === "REASSIGN"
                            ? `${nameOf(p.fromAssigneeId)} → ${nameOf(p.toAssigneeId)}`
                            : `${formatShortDate(p.fromStartDate)}~${formatShortDate(p.fromDueDate)} → ${formatShortDate(p.toStartDate)}~${formatShortDate(p.toDueDate)}`}
                        </span>
                        <span className="mt-0.5 block text-slate-500">{p.reason}</span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="flex gap-2 border-t border-slate-200 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-lg border border-slate-300 py-2.5 text-sm font-semibold text-slate-700"
          >
            취소
          </button>
          <button
            type="button"
            disabled={applying || selected.length === 0}
            onClick={() => onApply(selected)}
            className="flex-1 rounded-lg bg-indigo-600 py-2.5 text-sm font-bold text-white disabled:opacity-50"
          >
            {applying ? "적용 중..." : `선택한 ${selected.length}건 적용`}
          </button>
        </div>
      </div>
    </div>
  );
}
