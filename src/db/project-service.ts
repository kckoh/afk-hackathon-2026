import type { Project } from "@prisma/client";
import { prisma } from "./client";
import { parseConstraints, parseISODate, toISODate, type ProjectConstraints } from "./mappers";
import { loadOtherActiveTasks, loadProjectMembers, loadProjectTasks, sumHoursByAssignee } from "./queries";
import { detectProjectWarnings } from "../lib/rebalancer";
import type { MemberDTO, ProjectWarning, TaskDTO } from "../lib/types";

/**
 * API Route 들이 공유하는 프로젝트 단위 DB 조합 로직.
 * 도메인 계산(배정 점수, 경고, 리밸런싱)은 하지 않고 src/lib 함수에 넘길 데이터를 모으고,
 * src/lib 결과를 DB에 반영하는 역할만 한다.
 */

export interface ProjectContext {
  project: Project;
  constraints: ProjectConstraints;
  startDate: string;
  targetEndDate: string;
  members: MemberDTO[];
  tasks: TaskDTO[];
  otherActiveTasks: TaskDTO[];
  /** 타 ACTIVE 프로젝트에서 진행 중인 팀원별 공수 */
  existingActiveHours: Record<string, number>;
}

export async function loadProjectContext(projectId: string): Promise<ProjectContext | null> {
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) return null;
  const [members, tasks, otherActiveTasks] = await Promise.all([
    loadProjectMembers(project.id, project.constraintsJson),
    loadProjectTasks(project.id),
    loadOtherActiveTasks(project.id),
  ]);
  return {
    project,
    constraints: parseConstraints(project.constraintsJson),
    startDate: toISODate(project.startDate),
    targetEndDate: toISODate(project.targetEndDate),
    members,
    tasks,
    otherActiveTasks,
    existingActiveHours: sumHoursByAssignee(otherActiveTasks),
  };
}

/** 프로젝트의 현재 경고 목록 (프로젝트가 없으면 빈 배열) */
export async function loadProjectWarnings(projectId: string): Promise<ProjectWarning[]> {
  const ctx = await loadProjectContext(projectId);
  if (!ctx) return [];
  return detectProjectWarnings(ctx.tasks, ctx.members, ctx.existingActiveHours, ctx.targetEndDate);
}

export function toProjectJSON(p: Project) {
  return {
    id: p.id,
    title: p.title,
    prdText: p.prdText,
    status: p.status,
    generationMode: p.generationMode,
    startDate: toISODate(p.startDate),
    targetEndDate: toISODate(p.targetEndDate),
    constraints: parseConstraints(p.constraintsJson),
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

/**
 * 의존성 무결성 검사: predecessor → successor 간선을 추가하면 순환이 생기는지.
 * (successor 에서 출발해 기존 간선을 따라 predecessor 에 도달할 수 있으면 순환)
 * DB 저장 전 데이터 무결성 가드이며, 계획 단계의 사이클 제거는 src/lib/planner 가 담당한다.
 */
export function wouldCreateCycle(
  edges: { predecessorId: string; successorId: string }[],
  predecessorId: string,
  successorId: string,
): boolean {
  if (predecessorId === successorId) return true;
  const next = new Map<string, string[]>();
  for (const e of edges) {
    const list = next.get(e.predecessorId) ?? [];
    list.push(e.successorId);
    next.set(e.predecessorId, list);
  }
  const stack = [successorId];
  const visited = new Set<string>();
  while (stack.length > 0) {
    const cur = stack.pop() as string;
    if (cur === predecessorId) return true;
    if (visited.has(cur)) continue;
    visited.add(cur);
    for (const n of next.get(cur) ?? []) stack.push(n);
  }
  return false;
}

/* ------------------------------------------------------------------ */
/* src/lib 결과(배정/일정) 읽기                                          */
/* ------------------------------------------------------------------ */

/** assigner 결과 태스크에서 DB에 반영할 필드만 느슨하게 읽는다. */
export interface AssignmentPatch {
  assigneeId: string | null;
  matchScore: number | null;
  assignmentReason: string;
  startDate?: string;
  dueDate?: string;
}

/**
 * assignAndScheduleTasks() 결과 배열을 key(id 또는 tempId) → 배정 정보 Map 으로 변환.
 * Member 3 구현의 ScheduledTask 세부 필드명이 조금 달라도 안전하게 읽도록 방어적으로 처리한다.
 */
export function readScheduledTasks(scheduled: unknown): Map<string, AssignmentPatch> {
  const out = new Map<string, AssignmentPatch>();
  if (!Array.isArray(scheduled)) return out;
  for (const raw of scheduled) {
    if (!raw || typeof raw !== "object") continue;
    const s = raw as Record<string, unknown>;
    const key = typeof s.id === "string" ? s.id : typeof s.tempId === "string" ? s.tempId : null;
    if (!key) continue;
    const patch: AssignmentPatch = {
      assigneeId: typeof s.assigneeId === "string" && s.assigneeId ? s.assigneeId : null,
      matchScore: typeof s.matchScore === "number" && Number.isFinite(s.matchScore) ? s.matchScore : null,
      assignmentReason: typeof s.assignmentReason === "string" ? s.assignmentReason : "",
      startDate: typeof s.startDate === "string" && parseISODate(s.startDate) ? s.startDate.slice(0, 10) : undefined,
      dueDate: typeof s.dueDate === "string" && parseISODate(s.dueDate) ? s.dueDate.slice(0, 10) : undefined,
    };
    out.set(key, patch);
    // id와 tempId가 다를 경우 둘 다로 찾을 수 있게 한다.
    if (typeof s.tempId === "string" && s.tempId !== key) out.set(s.tempId, patch);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* 태스크 변경분 DB 반영                                                 */
/* ------------------------------------------------------------------ */

/**
 * before → after 로 바뀐 배정/일정 필드만 DB에 업데이트한다.
 * - 존재하지 않는 팀원으로의 배정은 무시한다.
 * - locked 태스크의 담당자는 바꾸지 않는다 (일정 순연은 허용).
 * @returns 실제로 변경된 태스크 수
 */
export async function persistTaskChanges(
  before: TaskDTO[],
  after: Partial<TaskDTO>[],
  validMemberIds: Set<string>,
): Promise<number> {
  const beforeById = new Map(before.map((t) => [t.id, t]));
  const updates: { id: string; data: Record<string, unknown> }[] = [];

  for (const a of after) {
    if (!a || typeof a.id !== "string") continue;
    const b = beforeById.get(a.id);
    if (!b) continue;
    const data: Record<string, unknown> = {};

    if (a.assigneeId !== undefined && a.assigneeId !== b.assigneeId && !b.locked) {
      if (a.assigneeId === null || validMemberIds.has(a.assigneeId)) {
        data.assigneeId = a.assigneeId;
        if (a.matchScore !== undefined) data.matchScore = a.matchScore;
        if (typeof a.assignmentReason === "string") data.assignmentReason = a.assignmentReason;
      }
    }
    if (typeof a.startDate === "string" && a.startDate !== b.startDate) {
      const d = parseISODate(a.startDate);
      if (d) data.startDate = d;
    }
    if (typeof a.dueDate === "string" && a.dueDate !== b.dueDate) {
      const d = parseISODate(a.dueDate);
      if (d) data.dueDate = d;
    }
    if (Object.keys(data).length > 0) updates.push({ id: a.id, data });
  }

  if (updates.length > 0) {
    await prisma.$transaction(updates.map((u) => prisma.task.update({ where: { id: u.id }, data: u.data })));
  }
  return updates.length;
}
