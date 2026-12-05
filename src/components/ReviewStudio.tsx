"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type {
  GenerationMode,
  MemberDTO,
  MemberRole,
  Priority,
  ProjectStatus,
  ProjectWarning,
  RebalancePreview,
  TaskDTO,
} from "../lib/types";
import { RebalanceModal } from "./RebalanceModal";
import {
  PRIORITY_LABELS,
  PRIORITY_OPTIONS,
  PRIORITY_STYLES,
  PROJECT_STATUS_LABELS,
  ROLE_LABELS,
  ROLE_OPTIONS,
  STATUS_LABELS,
  STATUS_STYLES,
  apiFetch,
  formatShortDate,
} from "./ui-helpers";

interface ProjectDetail {
  project: {
    id: string;
    title: string;
    status: ProjectStatus;
    generationMode: GenerationMode;
    startDate: string;
    targetEndDate: string;
  };
  members: MemberDTO[];
  milestones: { id: string; title: string; targetDate: string; orderIndex: number }[];
  epics: { id: string; milestoneId: string | null; title: string; priority: Priority; orderIndex: number }[];
  tasks: TaskDTO[];
  warnings: ProjectWarning[];
  existingActiveHours: Record<string, number>;
  workload: { weeks: WorkloadWeek[]; cells: WorkloadCell[] };
}

/** 엔진(buildWorkloadHeatmap) 결과 중 화면에서 쓰는 필드 */
interface WorkloadWeek {
  key: string;
  label: string;
}
interface WorkloadCell {
  memberId: string;
  weekKey: string;
  projectHours: number;
  otherProjectHours: number;
  capacityHours: number;
  utilization: number;
  level: "IDLE" | "OPTIMAL" | "WARNING" | "OVERLOAD";
  levelLabel: string;
}

const LEVEL_STYLES: Record<WorkloadCell["level"], string> = {
  IDLE: "bg-slate-100 text-slate-500",
  OPTIMAL: "bg-emerald-100 text-emerald-700",
  WARNING: "bg-amber-100 text-amber-800",
  OVERLOAD: "bg-rose-500 text-white",
};

type TaskPatch = Partial<Pick<TaskDTO, "assigneeId" | "estimatedHours" | "priority" | "locked" | "status">>;

const WARNING_STYLES: Record<ProjectWarning["level"], string> = {
  INFO: "border-sky-200 bg-sky-50 text-sky-800",
  WARNING: "border-amber-200 bg-amber-50 text-amber-800",
  OVERLOAD: "border-rose-200 bg-rose-50 text-rose-700",
  DEPENDENCY_CONFLICT: "border-orange-200 bg-orange-50 text-orange-800",
  DEADLINE_EXCEEDED: "border-rose-200 bg-rose-50 text-rose-700",
};

export function ReviewStudio({ projectId }: { projectId: string }) {
  const [detail, setDetail] = useState<ProjectDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [preview, setPreview] = useState<RebalancePreview | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const data = await apiFetch<ProjectDetail>(`/api/projects/${projectId}`);
      setDetail(data);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void load();
  }, [load]);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const patchTask = (taskId: string, patch: TaskPatch) =>
    run(`task-${taskId}`, async () => {
      const data = await apiFetch<{ task: TaskDTO; warnings: ProjectWarning[] }>(`/api/tasks/${taskId}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              tasks: prev.tasks.map((t) => (t.id === taskId ? data.task : t)),
              warnings: data.warnings ?? prev.warnings,
            }
          : prev,
      );
      void load(); // 주차별 부하(엔진 계산) 갱신
    });

  const deleteTask = (taskId: string) =>
    run(`task-${taskId}`, async () => {
      await apiFetch(`/api/tasks/${taskId}`, { method: "DELETE" });
      await load();
    });

  const reassignAll = () =>
    run("assign", async () => {
      await apiFetch(`/api/projects/${projectId}/assign`, { method: "POST", body: JSON.stringify({}) });
      await load();
      setNotice("고정(🔒)하지 않은 태스크를 AI가 다시 배정했습니다.");
    });

  const openRebalance = () =>
    run("rebalance", async () => {
      const data = await apiFetch<{ preview: RebalancePreview }>(`/api/projects/${projectId}/rebalance`, {
        method: "POST",
        body: JSON.stringify({ mode: "preview" }),
      });
      setPreview(data.preview);
    });

  const applyRebalance = (proposalIds: string[]) =>
    run("rebalance-apply", async () => {
      await apiFetch(`/api/projects/${projectId}/rebalance`, {
        method: "POST",
        body: JSON.stringify({ mode: "apply", proposalIds }),
      });
      setPreview(null);
      await load();
      setNotice(`리밸런싱 제안 ${proposalIds.length}건을 적용했습니다.`);
    });

  const publish = () =>
    run("publish", async () => {
      const data = await apiFetch<{ publishedCount: number }>(`/api/projects/${projectId}/publish`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      await load();
      setNotice(`${data.publishedCount}개 업무를 확정했습니다. 이제 팀원 화면에서 바로 확인할 수 있습니다.`);
    });

  // 팀원별 주차 부하: 엔진(buildWorkloadHeatmap)이 계산한 값을 그대로 표시
  const memberLoad = useMemo(() => {
    if (!detail) return [];
    const cells = detail.workload?.cells ?? [];
    return detail.members.map((m) => {
      const byWeek = detail.workload?.weeks.map((w) => cells.find((c) => c.memberId === m.id && c.weekKey === w.key)) ?? [];
      const mine = byWeek.filter((c): c is WorkloadCell => !!c);
      const peak = mine.reduce<WorkloadCell | null>((p, c) => (!p || c.utilization > p.utilization ? c : p), null);
      const projectHours = mine.reduce((sum, c) => sum + c.projectHours, 0);
      return { member: m, byWeek, peak, projectHours };
    });
  }, [detail]);

  // 마일스톤 → 에픽 → 태스크 그룹핑
  const groups = useMemo(() => {
    if (!detail) return [];
    const epicsByMs = new Map<string | null, ProjectDetail["epics"]>();
    for (const e of detail.epics) {
      const key = e.milestoneId;
      epicsByMs.set(key, [...(epicsByMs.get(key) ?? []), e]);
    }
    const tasksOf = (epicId: string | null) => detail.tasks.filter((t) => t.epicId === epicId);
    const result = detail.milestones.map((ms) => ({
      key: ms.id,
      title: ms.title,
      date: ms.targetDate,
      epics: (epicsByMs.get(ms.id) ?? []).map((e) => ({ epic: e, tasks: tasksOf(e.id) })),
    }));
    const orphanEpics = (epicsByMs.get(null) ?? []).map((e) => ({ epic: e, tasks: tasksOf(e.id) }));
    const noEpic = tasksOf(null).filter(Boolean);
    const knownEpic = new Set(detail.epics.map((e) => e.id));
    const lost = detail.tasks.filter((t) => t.epicId && !knownEpic.has(t.epicId));
    if (orphanEpics.length || noEpic.length || lost.length) {
      result.push({
        key: "etc",
        title: "기타",
        date: "",
        epics: [
          ...orphanEpics,
          ...(noEpic.length || lost.length
            ? [
                {
                  epic: { id: "none", milestoneId: null, title: "에픽 미지정", priority: "MEDIUM" as Priority, orderIndex: 999 },
                  tasks: [...noEpic, ...lost],
                },
              ]
            : []),
        ],
      });
    }
    return result;
  }, [detail]);

  if (loading) return <p className="py-10 text-center text-sm text-slate-400">계획을 불러오는 중...</p>;
  if (!detail) {
    return (
      <div className="space-y-3">
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error ?? "프로젝트를 찾을 수 없습니다."}
        </p>
        <Link href="/projects" className="text-sm font-semibold text-indigo-600">
          ← 프로젝트 목록
        </Link>
      </div>
    );
  }

  const { project, tasks, members, warnings } = detail;
  const draftCount = tasks.filter((t) => t.isDraft).length;
  const unassigned = tasks.filter((t) => !t.assigneeId).length;
  const isDraftProject = project.status === "DRAFT";

  return (
    <div className="space-y-5 pb-24">
      {/* 헤더 */}
      <div>
        <Link href="/projects" className="text-xs font-semibold text-slate-500">
          ← 프로젝트 목록
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{project.title}</h1>
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
              isDraftProject ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-700"
            }`}
          >
            {PROJECT_STATUS_LABELS[project.status]}
          </span>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          {formatShortDate(project.startDate)} ~ {formatShortDate(project.targetEndDate)} · 태스크 {tasks.length}개 ·{" "}
          {project.generationMode === "GEMINI" ? "Gemini 생성" : "로컬 엔진 생성"}
        </p>
      </div>

      {/* 액션 */}
      <div className="grid grid-cols-2 gap-2 sm:flex">
        <button
          type="button"
          onClick={reassignAll}
          disabled={busy !== null}
          className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-700 disabled:opacity-50"
        >
          {busy === "assign" ? "배정 중..." : "🤖 AI 다시 배정"}
        </button>
        <button
          type="button"
          onClick={openRebalance}
          disabled={busy !== null}
          className="rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-xs font-bold text-violet-700 disabled:opacity-50"
        >
          {busy === "rebalance" ? "분석 중..." : "⚖️ AI 리밸런싱"}
        </button>
        <button
          type="button"
          onClick={() => setShowAddForm((v) => !v)}
          className="col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 sm:col-span-1"
        >
          {showAddForm ? "추가 닫기" : "+ 태스크 추가"}
        </button>
      </div>

      {notice && (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{notice}</p>
      )}
      {error && (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>
      )}

      {showAddForm && (
        <AddTaskForm
          projectId={projectId}
          epics={detail.epics}
          members={members}
          onCreated={async () => {
            setShowAddForm(false);
            await load();
            setNotice("태스크를 추가했습니다.");
          }}
        />
      )}

      {/* 경고 */}
      {warnings.length > 0 && (
        <section className="space-y-1.5">
          <h2 className="text-sm font-bold text-slate-900">⚠️ 확인이 필요한 항목 {warnings.length}건</h2>
          {warnings.map((w) => (
            <p key={w.id} className={`rounded-lg border px-3 py-2 text-xs ${WARNING_STYLES[w.level]}`}>
              {w.message}
            </p>
          ))}
        </section>
      )}

      {/* 팀원 부하 (주차별) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-baseline justify-between">
          <h2 className="text-sm font-bold text-slate-900">팀원별 주차 부하</h2>
          <span className="text-[11px] text-slate-400">주간 가용시간 대비 · 타 프로젝트 포함</span>
        </div>
        <ul className="mt-3 space-y-2.5">
          {memberLoad.map(({ member, byWeek, peak, projectHours }) => (
            <li key={member.id} className="text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-800">
                  {member.name} <span className="font-normal text-slate-500">{ROLE_LABELS[member.role]}</span>
                </span>
                <span className="text-slate-500">
                  이 프로젝트 {projectHours}h
                  {peak && (
                    <b className={`ml-1.5 rounded px-1.5 py-0.5 ${LEVEL_STYLES[peak.level]}`}>
                      최대 {peak.utilization}% {peak.levelLabel}
                    </b>
                  )}
                </span>
              </div>
              <div className="mt-1 flex gap-1">
                {byWeek.map((c, i) => (
                  <span
                    key={detail.workload.weeks[i]?.key ?? i}
                    title={
                      c
                        ? `${detail.workload.weeks[i]?.label}: ${c.projectHours + c.otherProjectHours}h / ${c.capacityHours}h (${c.levelLabel})`
                        : undefined
                    }
                    className={`h-5 flex-1 rounded text-center text-[10px] leading-5 ${
                      c ? LEVEL_STYLES[c.level] : "bg-slate-50"
                    }`}
                  >
                    {c && c.utilization > 0 ? `${c.utilization}%` : ""}
                  </span>
                ))}
              </div>
            </li>
          ))}
        </ul>
        {detail.workload?.weeks.length > 0 && (
          <div className="mt-1 flex gap-1 text-[10px] text-slate-400">
            {detail.workload.weeks.map((w) => (
              <span key={w.key} className="flex-1 truncate text-center">
                {w.label.split(" ")[0]}
              </span>
            ))}
          </div>
        )}
      </section>

      {/* WBS */}
      <section className="space-y-4">
        {groups.map((g) => (
          <div key={g.key}>
            <div className="sticky top-[92px] z-10 -mx-1 flex items-center justify-between rounded-lg bg-slate-800 px-3 py-2 text-white">
              <h2 className="text-sm font-bold">{g.title}</h2>
              {g.date && <span className="text-[11px] opacity-80">목표 {formatShortDate(g.date)}</span>}
            </div>
            {g.epics.length === 0 && <p className="px-2 py-3 text-xs text-slate-400">에픽이 없습니다.</p>}
            {g.epics.map(({ epic, tasks: epicTasks }) => (
              <div key={epic.id} className="mt-3">
                <h3 className="flex items-center gap-2 px-1 text-sm font-bold text-slate-800">
                  {epic.title}
                  <span className={`rounded px-1.5 py-0.5 text-[10px] ${PRIORITY_STYLES[epic.priority]}`}>
                    {PRIORITY_LABELS[epic.priority]}
                  </span>
                  <span className="text-xs font-normal text-slate-400">{epicTasks.length}개</span>
                </h3>
                <ul className="mt-2 space-y-2">
                  {epicTasks.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      allTasks={tasks}
                      members={members}
                      saving={busy === `task-${task.id}`}
                      onPatch={(patch) => void patchTask(task.id, patch)}
                      onDelete={() => void deleteTask(task.id)}
                    />
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ))}
      </section>

      {/* 하단 확정 바 */}
      {(isDraftProject || draftCount > 0) && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center gap-3">
            <p className="flex-1 text-xs text-slate-600">
              초안 {draftCount}건
              {unassigned > 0 ? (
                <span className="font-semibold text-rose-600"> · 미배정 {unassigned}건</span>
              ) : (
                " · 모두 배정됨"
              )}
            </p>
            <button
              type="button"
              onClick={publish}
              disabled={busy !== null || unassigned > 0}
              className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50"
            >
              {busy === "publish" ? "확정 중..." : "일괄 확정 · 팀원에게 배포"}
            </button>
          </div>
        </div>
      )}

      {preview && (
        <RebalanceModal
          preview={preview}
          members={members}
          applying={busy === "rebalance-apply"}
          onApply={(ids) => void applyRebalance(ids)}
          onClose={() => setPreview(null)}
        />
      )}
    </div>
  );
}

function TaskCard({
  task,
  allTasks,
  members,
  saving,
  onPatch,
  onDelete,
}: {
  task: TaskDTO;
  allTasks: TaskDTO[];
  members: MemberDTO[];
  saving: boolean;
  onPatch: (patch: TaskPatch) => void;
  onDelete: () => void;
}) {
  const [hours, setHours] = useState(String(task.estimatedHours));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => setHours(String(task.estimatedHours)), [task.estimatedHours]);

  const predecessors = task.predecessorIds
    .map((id) => allTasks.find((t) => t.id === id)?.title)
    .filter(Boolean) as string[];

  // 필요 직무가 맞는 팀원을 먼저 보여준다
  const sortedMembers = [...members].sort(
    (a, b) => Number(b.role === task.requiredRole) - Number(a.role === task.requiredRole),
  );

  return (
    <li
      className={`rounded-xl border bg-white p-3 shadow-sm ${
        task.assigneeId ? "border-slate-200" : "border-rose-300"
      } ${saving ? "opacity-60" : ""}`}
    >
      <div className="flex items-start gap-2">
        <button type="button" onClick={() => setOpen((v) => !v)} className="min-w-0 flex-1 text-left">
          <p className="text-sm font-semibold leading-snug text-slate-900">{task.title}</p>
          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700">
              {ROLE_LABELS[task.requiredRole]}
            </span>
            <span className={`rounded px-1.5 py-0.5 font-medium ${STATUS_STYLES[task.status]}`}>
              {STATUS_LABELS[task.status]}
            </span>
            <span>
              {formatShortDate(task.startDate)}~{formatShortDate(task.dueDate)}
            </span>
            {task.matchScore !== null && <span>· 적합도 {Math.round(task.matchScore)}점</span>}
          </p>
        </button>
        <button
          type="button"
          onClick={() => onPatch({ locked: !task.locked })}
          title={task.locked ? "담당자 고정 해제" : "담당자 고정 (AI 재배정 제외)"}
          className={`shrink-0 rounded-md px-1.5 py-1 text-sm ${task.locked ? "bg-amber-100" : "bg-slate-50 grayscale"}`}
        >
          {task.locked ? "🔒" : "🔓"}
        </button>
      </div>

      {/* 빠른 편집 */}
      <div className="mt-2.5 grid grid-cols-[1fr_auto_auto] gap-1.5">
        <select
          aria-label="담당자"
          value={task.assigneeId ?? ""}
          onChange={(e) => onPatch({ assigneeId: e.target.value || null })}
          className={`min-w-0 rounded-lg border px-2 py-1.5 text-xs ${
            task.assigneeId ? "border-slate-300" : "border-rose-300 text-rose-600"
          }`}
        >
          <option value="">미배정</option>
          {sortedMembers.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} ({ROLE_LABELS[m.role]}){m.role === task.requiredRole ? " ✓" : ""}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-1 rounded-lg border border-slate-300 px-2 text-xs">
          <input
            aria-label="예상 공수"
            type="number"
            inputMode="decimal"
            min={0.5}
            step={0.5}
            value={hours}
            onChange={(e) => setHours(e.target.value)}
            onBlur={() => {
              const n = Number(hours);
              if (Number.isFinite(n) && n > 0 && n !== task.estimatedHours) onPatch({ estimatedHours: n });
              else setHours(String(task.estimatedHours));
            }}
            className="w-10 bg-transparent py-1.5 text-right outline-none"
          />
          h
        </label>
        <select
          aria-label="우선순위"
          value={task.priority}
          onChange={(e) => onPatch({ priority: e.target.value as Priority })}
          className={`rounded-lg border-0 px-2 py-1.5 text-xs font-semibold ${PRIORITY_STYLES[task.priority]}`}
        >
          {PRIORITY_OPTIONS.map((p) => (
            <option key={p} value={p}>
              {PRIORITY_LABELS[p]}
            </option>
          ))}
        </select>
      </div>

      {open && (
        <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
          {task.description && <p>{task.description}</p>}
          {task.assignmentReason && (
            <p>
              <b className="text-slate-800">배정 사유</b> · {task.assignmentReason}
            </p>
          )}
          {task.requiredSkills.length > 0 && (
            <p>
              <b className="text-slate-800">필요 스킬</b> · {task.requiredSkills.join(", ")}
            </p>
          )}
          {predecessors.length > 0 && (
            <p>
              <b className="text-slate-800">선행 업무</b> · {predecessors.join(", ")}
            </p>
          )}
          <div className="pt-1 text-right">
            {confirmDelete ? (
              <span className="inline-flex gap-2">
                <button type="button" onClick={() => setConfirmDelete(false)} className="text-slate-500">
                  취소
                </button>
                <button type="button" onClick={onDelete} className="font-bold text-rose-600">
                  정말 삭제
                </button>
              </span>
            ) : (
              <button type="button" onClick={() => setConfirmDelete(true)} className="text-rose-500">
                태스크 삭제
              </button>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

function AddTaskForm({
  projectId,
  epics,
  members,
  onCreated,
}: {
  projectId: string;
  epics: ProjectDetail["epics"];
  members: MemberDTO[];
  onCreated: () => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [epicId, setEpicId] = useState(epics[0]?.id ?? "");
  const [requiredRole, setRequiredRole] = useState<MemberRole>("FRONTEND");
  const [estimatedHours, setEstimatedHours] = useState("8");
  const [priority, setPriority] = useState<Priority>("MEDIUM");
  const [assigneeId, setAssigneeId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setError("태스크명을 입력해 주세요.");
    setSaving(true);
    setError(null);
    try {
      await apiFetch("/api/tasks", {
        method: "POST",
        body: JSON.stringify({
          projectId,
          epicId: epicId || undefined,
          title,
          requiredRole,
          estimatedHours: Number(estimatedHours),
          priority,
          assigneeId: assigneeId || undefined,
        }),
      });
      await onCreated();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const field = "mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-sm";
  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4">
      <h2 className="text-sm font-bold text-slate-900">태스크 직접 추가</h2>
      <label className="block text-xs font-semibold text-slate-600">
        태스크명
        <input value={title} onChange={(e) => setTitle(e.target.value)} className={field} />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs font-semibold text-slate-600">
          에픽
          <select value={epicId} onChange={(e) => setEpicId(e.target.value)} className={field}>
            <option value="">에픽 미지정</option>
            {epics.map((ep) => (
              <option key={ep.id} value={ep.id}>
                {ep.title}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600">
          필요 직무
          <select value={requiredRole} onChange={(e) => setRequiredRole(e.target.value as MemberRole)} className={field}>
            {ROLE_OPTIONS.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600">
          예상 공수(h)
          <input
            type="number"
            inputMode="decimal"
            min={0.5}
            step={0.5}
            value={estimatedHours}
            onChange={(e) => setEstimatedHours(e.target.value)}
            className={field}
          />
        </label>
        <label className="text-xs font-semibold text-slate-600">
          우선순위
          <select value={priority} onChange={(e) => setPriority(e.target.value as Priority)} className={field}>
            {PRIORITY_OPTIONS.map((p) => (
              <option key={p} value={p}>
                {PRIORITY_LABELS[p]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="block text-xs font-semibold text-slate-600">
        담당자 (선택)
        <select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)} className={field}>
          <option value="">나중에 배정</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} ({ROLE_LABELS[m.role]})
            </option>
          ))}
        </select>
      </label>
      {error && <p className="text-xs text-rose-600">{error}</p>}
      <button
        type="submit"
        disabled={saving}
        className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-bold text-white disabled:opacity-50"
      >
        {saving ? "추가 중..." : "추가하기"}
      </button>
    </form>
  );
}
