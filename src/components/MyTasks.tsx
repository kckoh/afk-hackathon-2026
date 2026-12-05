"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import type { ProjectStatus, TaskDTO, TaskStatus } from "../lib/types";
import { MEMBER_ROLE_LABELS, useRole } from "./RoleContext";
import {
  PRIORITY_LABELS,
  PRIORITY_STYLES,
  STATUS_LABELS,
  STATUS_STYLES,
  apiFetch,
  daysUntil,
  formatShortDate,
} from "./ui-helpers";

interface MyTask extends TaskDTO {
  projectTitle: string;
  blockedBy: string[];
}

const SECTIONS: { status: TaskStatus; empty: string }[] = [
  { status: "IN_PROGRESS", empty: "진행 중인 업무가 없습니다." },
  { status: "BACKLOG", empty: "대기 중인 할 일이 없습니다." },
  { status: "IN_REVIEW", empty: "검토 중인 업무가 없습니다." },
  { status: "DONE", empty: "아직 완료한 업무가 없습니다." },
];

const NEXT_ACTIONS: Partial<Record<TaskStatus, { to: TaskStatus; label: string }[]>> = {
  BACKLOG: [{ to: "IN_PROGRESS", label: "시작하기" }],
  IN_PROGRESS: [
    { to: "IN_REVIEW", label: "검토 요청" },
    { to: "DONE", label: "완료" },
  ],
  IN_REVIEW: [
    { to: "DONE", label: "완료" },
    { to: "IN_PROGRESS", label: "다시 진행" },
  ],
  DONE: [{ to: "IN_PROGRESS", label: "다시 열기" }],
};

function dueLabel(task: TaskDTO): { text: string; className: string } {
  if (task.status === "DONE") return { text: `마감 ${formatShortDate(task.dueDate)}`, className: "text-slate-400" };
  const d = daysUntil(task.dueDate);
  if (d < 0) return { text: `${-d}일 지연`, className: "font-bold text-rose-600" };
  if (d === 0) return { text: "오늘 마감", className: "font-bold text-rose-600" };
  if (d <= 2) return { text: `D-${d}`, className: "font-bold text-amber-600" };
  return { text: `D-${d} (${formatShortDate(task.dueDate)})`, className: "text-slate-500" };
}

export function MyTasks() {
  const { currentMember, loading: roleLoading } = useRole();
  const [tasks, setTasks] = useState<MyTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [showDone, setShowDone] = useState(false);

  const memberId = currentMember?.id;

  const load = useCallback(async () => {
    if (!memberId) return;
    setLoading(true);
    setError(null);
    try {
      const { projects } = await apiFetch<{ projects: { id: string; title: string; status: ProjectStatus }[] }>(
        "/api/projects",
      );
      const active = projects.filter((p) => p.status === "ACTIVE");
      const details = await Promise.all(
        active.map((p) => apiFetch<{ tasks: TaskDTO[] }>(`/api/projects/${p.id}`).then((d) => ({ p, tasks: d.tasks }))),
      );
      const mine: MyTask[] = [];
      for (const { p, tasks: projectTasks } of details) {
        const byId = new Map(projectTasks.map((t) => [t.id, t]));
        for (const t of projectTasks) {
          if (t.assigneeId !== memberId || t.isDraft) continue;
          const blockedBy = t.predecessorIds
            .map((id) => byId.get(id))
            .filter((pre): pre is TaskDTO => !!pre && pre.status !== "DONE")
            .map((pre) => pre.title);
          mine.push({ ...t, projectTitle: p.title, blockedBy });
        }
      }
      mine.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
      setTasks(mine);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [memberId]);

  useEffect(() => {
    void load();
  }, [load]);

  const changeStatus = async (task: MyTask, status: TaskStatus) => {
    setSavingId(task.id);
    setError(null);
    try {
      const { task: updated } = await apiFetch<{ task: TaskDTO }>(`/api/tasks/${task.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, ...updated } : t)));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSavingId(null);
    }
  };

  const summary = useMemo(() => {
    const open = tasks.filter((t) => t.status !== "DONE");
    return {
      open: open.length,
      hours: open.reduce((s, t) => s + t.estimatedHours, 0),
      urgent: open.filter((t) => daysUntil(t.dueDate) <= 2).length,
      done: tasks.length - open.length,
    };
  }, [tasks]);

  if (roleLoading && !currentMember) {
    return <p className="py-10 text-center text-sm text-slate-400">사용자 정보를 불러오는 중...</p>;
  }
  if (!currentMember) {
    return (
      <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
        등록된 팀원 정보를 불러오지 못했습니다. 상단에서 사용자를 선택해 주세요.
      </p>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <span
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-base font-bold text-white"
          style={{ backgroundColor: currentMember.avatarColor }}
        >
          {currentMember.name.slice(0, 1)}
        </span>
        <div>
          <h1 className="text-xl font-bold text-slate-900">{currentMember.name}님의 업무</h1>
          <p className="text-xs text-slate-500">
            {MEMBER_ROLE_LABELS[currentMember.role]} · 주 {currentMember.weeklyCapacityHours}h 가용
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="ml-auto rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600"
        >
          새로고침
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-slate-200 bg-white p-3 text-center">
          <p className="text-[11px] text-slate-500">남은 업무</p>
          <p className="text-lg font-bold text-slate-900">{summary.open}개</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3 text-center">
          <p className="text-[11px] text-slate-500">남은 공수</p>
          <p className="text-lg font-bold text-slate-900">{summary.hours}h</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3 text-center">
          <p className="text-[11px] text-slate-500">마감 임박</p>
          <p className={`text-lg font-bold ${summary.urgent ? "text-rose-600" : "text-slate-900"}`}>{summary.urgent}개</p>
        </div>
      </div>

      {error && (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>
      )}

      {loading ? (
        <p className="py-10 text-center text-sm text-slate-400">배정된 업무를 불러오는 중...</p>
      ) : (
        SECTIONS.filter((s) => s.status !== "DONE" || showDone).map((section) => {
          const list = tasks.filter((t) => t.status === section.status);
          return (
            <section key={section.status}>
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <span className={`rounded px-1.5 py-0.5 text-[11px] ${STATUS_STYLES[section.status]}`}>
                  {STATUS_LABELS[section.status]}
                </span>
                <span className="text-xs font-normal text-slate-400">{list.length}개</span>
              </h2>
              {list.length === 0 ? (
                <p className="mt-2 rounded-xl border border-dashed border-slate-200 px-4 py-4 text-center text-xs text-slate-400">
                  {section.empty}
                </p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {list.map((task) => {
                    const due = dueLabel(task);
                    return (
                      <li
                        key={task.id}
                        className={`rounded-xl border bg-white p-3.5 shadow-sm ${
                          savingId === task.id ? "opacity-60" : ""
                        } ${task.blockedBy.length && task.status !== "DONE" ? "border-amber-200" : "border-slate-200"}`}
                      >
                        <p className="text-[11px] font-medium text-indigo-600">{task.projectTitle}</p>
                        <p className="mt-0.5 text-sm font-semibold leading-snug text-slate-900">{task.title}</p>
                        <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className={`rounded px-1.5 py-0.5 font-medium ${PRIORITY_STYLES[task.priority]}`}>
                            {PRIORITY_LABELS[task.priority]}
                          </span>
                          <span className="text-slate-500">{task.estimatedHours}h</span>
                          <span className="text-slate-300">·</span>
                          <span className="text-slate-500">
                            {formatShortDate(task.startDate)}~{formatShortDate(task.dueDate)}
                          </span>
                          <span className={`ml-auto ${due.className}`}>{due.text}</span>
                        </p>
                        {task.blockedBy.length > 0 && task.status !== "DONE" && (
                          <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800">
                            ⏳ 먼저 끝나야 하는 업무: {task.blockedBy.join(", ")}
                          </p>
                        )}
                        {task.assignmentReason && (
                          <p className="mt-2 text-[11px] text-slate-500">💡 {task.assignmentReason}</p>
                        )}
                        <div className="mt-3 flex gap-2">
                          {(NEXT_ACTIONS[task.status] ?? []).map((action, i) => (
                            <button
                              key={action.to}
                              type="button"
                              disabled={savingId !== null}
                              onClick={() => void changeStatus(task, action.to)}
                              className={`flex-1 rounded-lg py-2 text-xs font-bold disabled:opacity-50 ${
                                i === 0
                                  ? "bg-teal-600 text-white hover:bg-teal-700"
                                  : "border border-slate-300 bg-white text-slate-700"
                              }`}
                            >
                              {action.label}
                            </button>
                          ))}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })
      )}

      {!loading && (
        <button
          type="button"
          onClick={() => setShowDone((v) => !v)}
          className="w-full rounded-lg py-2 text-xs font-semibold text-slate-500"
        >
          {showDone ? "완료한 업무 숨기기" : `완료한 업무 ${summary.done}개 보기`}
        </button>
      )}
    </div>
  );
}
