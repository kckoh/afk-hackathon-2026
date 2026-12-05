import { prisma } from "../../../../db/client";
import {
  MEMBER_ROLES,
  PRIORITIES,
  TASK_STATUSES,
  parseISODate,
  taskInclude,
  toTaskDTO,
} from "../../../../db/mappers";
import { loadProjectWarnings } from "../../../../db/project-service";
import {
  type IdParams,
  badRequest,
  handle,
  json,
  notFound,
  optionalBoolean,
  optionalEnum,
  optionalNumber,
  optionalString,
  optionalStringArray,
  readJsonObject,
} from "../../_lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * PATCH /api/tasks/[id] → { task, warnings }
 * body: { status?, assigneeId?(null=미배정), estimatedHours?, priority?, locked?, startDate?, dueDate?,
 *         title?, description?, requiredRole?, requiredSkills?, epicId?(null 허용) }
 */
export const PATCH = handle<IdParams>(async (req, { params }) => {
  const { id } = await params;
  const existing = await prisma.task.findUnique({ where: { id } });
  if (!existing) throw notFound("태스크를 찾을 수 없습니다.");

  const body = await readJsonObject(req);
  const data: Record<string, unknown> = {};

  const status = optionalEnum(body, "status", "상태", TASK_STATUSES);
  if (status !== undefined) data.status = status;

  const priority = optionalEnum(body, "priority", "우선순위", PRIORITIES);
  if (priority !== undefined) data.priority = priority;

  const requiredRole = optionalEnum(body, "requiredRole", "필요 직무", MEMBER_ROLES);
  if (requiredRole !== undefined) data.requiredRole = requiredRole;

  const requiredSkills = optionalStringArray(body, "requiredSkills", "필요 스킬");
  if (requiredSkills !== undefined) data.requiredSkillsJson = JSON.stringify(requiredSkills);

  const estimatedHours = optionalNumber(body, "estimatedHours", "예상 공수", { min: 0.5, max: 400 });
  if (estimatedHours !== undefined) data.estimatedHours = estimatedHours;

  const locked = optionalBoolean(body, "locked", "담당자 고정");
  if (locked !== undefined) data.locked = locked;

  const title = optionalString(body, "title", "태스크명", 200);
  if (title !== undefined) {
    if (!title) throw badRequest("태스크명을 입력해 주세요.");
    data.title = title;
  }
  const description = optionalString(body, "description", "설명", 5000);
  if (description !== undefined) data.description = description;

  // 담당자: 문자열 = 배정, null = 미배정
  if ("assigneeId" in body) {
    const v = body.assigneeId;
    if (v !== null && typeof v !== "string") throw badRequest("담당자 ID 형식이 올바르지 않습니다.");
    const assigneeId = v ? v : null;
    if (assigneeId && !(await prisma.member.findUnique({ where: { id: assigneeId }, select: { id: true } }))) {
      throw badRequest("존재하지 않는 담당자입니다.");
    }
    if (assigneeId !== existing.assigneeId) {
      data.assigneeId = assigneeId;
      data.matchScore = null;
      data.assignmentReason = assigneeId ? "리드가 직접 배정" : "";
    }
  }

  // 에픽: 같은 프로젝트의 에픽만 허용, null = 에픽 해제
  if ("epicId" in body) {
    const v = body.epicId;
    if (v !== null && typeof v !== "string") throw badRequest("에픽 ID 형식이 올바르지 않습니다.");
    if (v) {
      const epic = await prisma.epic.findUnique({ where: { id: v }, select: { projectId: true } });
      if (!epic || epic.projectId !== existing.projectId) throw badRequest("해당 프로젝트의 에픽이 아닙니다.");
    }
    data.epicId = v || null;
  }

  // 일정
  if (body.startDate !== undefined) {
    const d = parseISODate(body.startDate);
    if (!d) throw badRequest("시작일을 YYYY-MM-DD 형식으로 입력해 주세요.");
    data.startDate = d;
  }
  if (body.dueDate !== undefined) {
    const d = parseISODate(body.dueDate);
    if (!d) throw badRequest("마감일을 YYYY-MM-DD 형식으로 입력해 주세요.");
    data.dueDate = d;
  }
  const nextStart = (data.startDate as Date | undefined) ?? existing.startDate;
  const nextDue = (data.dueDate as Date | undefined) ?? existing.dueDate;
  if (nextDue < nextStart) throw badRequest("마감일은 시작일 이후여야 합니다.");

  if (Object.keys(data).length === 0) throw badRequest("변경할 항목이 없습니다.");

  const updated = await prisma.task.update({ where: { id }, data, include: taskInclude });
  const warnings = await loadProjectWarnings(existing.projectId);
  return json({ task: toTaskDTO(updated), warnings });
});

/** DELETE /api/tasks/[id] → { deleted: true } (연결된 의존성도 함께 삭제) */
export const DELETE = handle<IdParams>(async (_req, { params }) => {
  const { id } = await params;
  const existing = await prisma.task.findUnique({ where: { id }, select: { id: true } });
  if (!existing) throw notFound("태스크를 찾을 수 없습니다.");
  await prisma.task.delete({ where: { id } });
  return json({ deleted: true });
});
