import { prisma } from "./client";
import { ACTIVE_WORK_STATUSES, parseConstraints, taskInclude, toMemberDTO, toTaskDTO } from "./mappers";
import type { MemberDTO, TaskDTO } from "../lib/types";

/** 전체 팀원 (생성순) */
export async function loadAllMembers(): Promise<MemberDTO[]> {
  const rows = await prisma.member.findMany({ orderBy: { createdAt: "asc" } });
  return rows.map(toMemberDTO);
}

/**
 * 프로젝트 참여 팀원.
 * constraintsJson.memberIds 가 비어 있으면 전체 팀원을 참여자로 본다.
 * 이미 프로젝트 태스크를 맡고 있는 팀원은 목록에서 빠지지 않게 함께 포함한다.
 */
export async function loadProjectMembers(projectId: string, constraintsJson: string): Promise<MemberDTO[]> {
  const { memberIds } = parseConstraints(constraintsJson);
  const all = await loadAllMembers();
  if (memberIds.length === 0) return all;
  const assigned = await prisma.task.findMany({
    where: { projectId, assigneeId: { not: null } },
    select: { assigneeId: true },
    distinct: ["assigneeId"],
  });
  const ids = new Set<string>([...memberIds, ...assigned.map((a) => a.assigneeId as string)]);
  return all.filter((m) => ids.has(m.id));
}

/** 프로젝트의 모든 태스크 DTO (선행 의존성·마일스톤 제목 포함) */
export async function loadProjectTasks(projectId: string): Promise<TaskDTO[]> {
  const rows = await prisma.task.findMany({
    where: { projectId },
    include: taskInclude,
    orderBy: [{ startDate: "asc" }, { createdAt: "asc" }],
  });
  return rows.map(toTaskDTO);
}

/**
 * 다른 ACTIVE 프로젝트에서 진행 중(BACKLOG | IN_PROGRESS | IN_REVIEW)인 태스크.
 * 워크로드 히트맵의 "타 프로젝트 부하" 계산에 쓰인다.
 */
export async function loadOtherActiveTasks(excludeProjectId?: string): Promise<TaskDTO[]> {
  const rows = await prisma.task.findMany({
    where: {
      status: { in: [...ACTIVE_WORK_STATUSES] },
      assigneeId: { not: null },
      project: { status: "ACTIVE" },
      ...(excludeProjectId ? { projectId: { not: excludeProjectId } } : {}),
    },
    include: taskInclude,
  });
  return rows.map(toTaskDTO);
}

/** 팀원별 타 프로젝트 진행 중 공수 합계 (시간) */
export function sumHoursByAssignee(tasks: Pick<TaskDTO, "assigneeId" | "estimatedHours">[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const t of tasks) {
    if (!t.assigneeId) continue;
    out[t.assigneeId] = (out[t.assigneeId] ?? 0) + t.estimatedHours;
  }
  return out;
}

export async function getExistingActiveHours(excludeProjectId?: string): Promise<Record<string, number>> {
  return sumHoursByAssignee(await loadOtherActiveTasks(excludeProjectId));
}
