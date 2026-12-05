import type { Member, Task, TaskDependency } from "@prisma/client";
import type {
  AppRole,
  MemberDTO,
  MemberRole,
  PlanningMode,
  Priority,
  TaskDTO,
  TaskStatus,
} from "../lib/types";

/* ------------------------------------------------------------------ */
/* 열거 값 (src/lib/types.ts 와 동일한 값 집합 — 런타임 검증용)          */
/* ------------------------------------------------------------------ */

export const MEMBER_ROLES: readonly MemberRole[] = [
  "PM",
  "DESIGN",
  "FRONTEND",
  "BACKEND",
  "FULLSTACK",
  "QA",
  "DEVOPS",
];
export const APP_ROLES: readonly AppRole[] = ["LEAD", "MEMBER"];
export const PRIORITIES: readonly Priority[] = ["URGENT", "HIGH", "MEDIUM", "LOW"];
export const TASK_STATUSES: readonly TaskStatus[] = [
  "DRAFT",
  "BACKLOG",
  "IN_PROGRESS",
  "IN_REVIEW",
  "DONE",
];
export const PLANNING_MODES: readonly PlanningMode[] = ["balanced", "speed"];

/** 다른 ACTIVE 프로젝트에서 "진행 중 공수"로 집계하는 상태 */
export const ACTIVE_WORK_STATUSES: readonly TaskStatus[] = ["BACKLOG", "IN_PROGRESS", "IN_REVIEW"];

export function isOneOf<T extends string>(values: readonly T[], v: unknown): v is T {
  return typeof v === "string" && (values as readonly string[]).includes(v);
}

/* ------------------------------------------------------------------ */
/* 날짜 (DB: UTC 자정 DateTime  <->  API: "YYYY-MM-DD")                 */
/* ------------------------------------------------------------------ */

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function toISODate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** "YYYY-MM-DD" 문자열을 UTC 자정 Date로 변환. 형식이 틀리면 null */
export function parseISODate(value: unknown): Date | null {
  if (typeof value !== "string") return null;
  const s = value.length > 10 ? value.slice(0, 10) : value;
  if (!ISO_DATE_RE.test(s)) return null;
  const d = new Date(`${s}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime()) || toISODate(d) !== s) return null;
  return d;
}

export function addDays(d: Date, days: number): Date {
  const r = new Date(d.getTime());
  r.setUTCDate(r.getUTCDate() + days);
  return r;
}

/* ------------------------------------------------------------------ */
/* JSON 배열 컬럼                                                       */
/* ------------------------------------------------------------------ */

export function parseStringArray(json: string | null | undefined): string[] {
  if (!json) return [];
  try {
    const v: unknown = JSON.parse(json);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function toStringArrayJson(value: unknown): string {
  if (!Array.isArray(value)) return "[]";
  const cleaned = value
    .filter((x): x is string => typeof x === "string")
    .map((x) => x.trim())
    .filter(Boolean);
  return JSON.stringify(Array.from(new Set(cleaned)));
}

export interface ProjectConstraints {
  memberIds: string[];
  planningMode: PlanningMode;
}

export function parseConstraints(json: string | null | undefined): ProjectConstraints {
  let raw: Record<string, unknown> = {};
  try {
    const v: unknown = JSON.parse(json || "{}");
    if (v && typeof v === "object" && !Array.isArray(v)) raw = v as Record<string, unknown>;
  } catch {
    /* 무시하고 기본값 사용 */
  }
  return {
    memberIds: Array.isArray(raw.memberIds)
      ? raw.memberIds.filter((x): x is string => typeof x === "string")
      : [],
    planningMode: isOneOf(PLANNING_MODES, raw.planningMode) ? raw.planningMode : "balanced",
  };
}

/* ------------------------------------------------------------------ */
/* DB 레코드 -> DTO                                                     */
/* ------------------------------------------------------------------ */

export function toMemberDTO(m: Member): MemberDTO {
  return {
    id: m.id,
    name: m.name,
    email: m.email,
    role: (isOneOf(MEMBER_ROLES, m.role) ? m.role : "FULLSTACK") as MemberRole,
    appRole: (isOneOf(APP_ROLES, m.appRole) ? m.appRole : "MEMBER") as AppRole,
    skills: parseStringArray(m.skillsJson),
    weeklyCapacityHours: m.weeklyCapacityHours,
    avatarColor: m.avatarColor,
  };
}

export type TaskWithRelations = Task & {
  predecessors?: Pick<TaskDependency, "predecessorId">[];
  epic?: { milestone?: { title: string } | null } | null;
};

export function toTaskDTO(t: TaskWithRelations): TaskDTO {
  return {
    id: t.id,
    projectId: t.projectId,
    epicId: t.epicId,
    milestoneTitle: t.epic?.milestone?.title ?? undefined,
    title: t.title,
    description: t.description,
    requiredRole: (isOneOf(MEMBER_ROLES, t.requiredRole) ? t.requiredRole : "FULLSTACK") as MemberRole,
    requiredSkills: parseStringArray(t.requiredSkillsJson),
    estimatedHours: t.estimatedHours,
    priority: (isOneOf(PRIORITIES, t.priority) ? t.priority : "MEDIUM") as Priority,
    status: (isOneOf(TASK_STATUSES, t.status) ? t.status : "DRAFT") as TaskStatus,
    assigneeId: t.assigneeId,
    matchScore: t.matchScore,
    assignmentReason: t.assignmentReason,
    locked: t.locked,
    startDate: toISODate(t.startDate),
    dueDate: toISODate(t.dueDate),
    isDraft: t.isDraft,
    predecessorIds: (t.predecessors ?? []).map((d) => d.predecessorId),
  };
}

/** toTaskDTO에 필요한 관계를 함께 읽기 위한 Prisma include */
export const taskInclude = {
  predecessors: { select: { predecessorId: true } },
  epic: { select: { milestone: { select: { title: true } } } },
} as const;
