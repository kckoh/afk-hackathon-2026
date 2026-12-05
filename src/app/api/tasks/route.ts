import { prisma } from "../../../db/client";
import { MEMBER_ROLES, PRIORITIES, addDays, parseISODate, taskInclude, toTaskDTO } from "../../../db/mappers";
import { loadProjectWarnings } from "../../../db/project-service";
import {
  badRequest,
  handle,
  json,
  notFound,
  optionalEnum,
  optionalNumber,
  optionalString,
  optionalStringArray,
  readJsonObject,
  requireString,
} from "../_lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** 하루 순수 집중 작업 시간 (detailed-design 5.2.C 와 동일 기준) */
const FOCUS_HOURS_PER_DAY = 6;

/**
 * POST /api/tasks → 201 { task, warnings }
 * body: { projectId, epicId?, title, description?, requiredRole, requiredSkills?, estimatedHours,
 *         priority?, predecessorIds?, assigneeId?, startDate?, dueDate? }
 * 일정을 생략하면 선행 태스크 종료 다음 날(없으면 프로젝트 시작일)부터 공수 기준으로 잡는다.
 */
export const POST = handle(async (req: Request) => {
  const body = await readJsonObject(req);
  const projectId = requireString(body, "projectId", "프로젝트 ID", 100);
  const title = requireString(body, "title", "태스크명", 200);
  const description = optionalString(body, "description", "설명", 5000) ?? "";
  const requiredRole = optionalEnum(body, "requiredRole", "필요 직무", MEMBER_ROLES);
  if (!requiredRole) throw badRequest("필요 직무를 선택해 주세요.");
  const requiredSkills = optionalStringArray(body, "requiredSkills", "필요 스킬") ?? [];
  const estimatedHours = optionalNumber(body, "estimatedHours", "예상 공수", { min: 0.5, max: 400 });
  if (estimatedHours === undefined) throw badRequest("예상 공수(시간)를 입력해 주세요.");
  const priority = optionalEnum(body, "priority", "우선순위", PRIORITIES) ?? "MEDIUM";
  const predecessorIds = optionalStringArray(body, "predecessorIds", "선행 태스크") ?? [];
  const epicId = optionalString(body, "epicId", "에픽 ID", 100) || null;
  const assigneeId = optionalString(body, "assigneeId", "담당자 ID", 100) || null;

  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) throw notFound("프로젝트를 찾을 수 없습니다.");
  if (project.status === "ARCHIVED") throw badRequest("보관된 프로젝트에는 태스크를 추가할 수 없습니다.");

  if (epicId) {
    const epic = await prisma.epic.findUnique({ where: { id: epicId }, select: { projectId: true } });
    if (!epic || epic.projectId !== projectId) throw badRequest("해당 프로젝트의 에픽이 아닙니다.");
  }
  if (assigneeId && !(await prisma.member.findUnique({ where: { id: assigneeId }, select: { id: true } }))) {
    throw badRequest("존재하지 않는 담당자입니다.");
  }

  const preds = predecessorIds.length
    ? await prisma.task.findMany({
        where: { id: { in: predecessorIds } },
        select: { id: true, projectId: true, dueDate: true },
      })
    : [];
  if (preds.length !== predecessorIds.length || preds.some((p) => p.projectId !== projectId)) {
    throw badRequest("선행 태스크는 같은 프로젝트의 기존 태스크여야 합니다.");
  }

  // 일정: 입력값 우선, 없으면 선행 종료 다음 날 / 프로젝트 시작일
  const durationDays = Math.max(1, Math.ceil(estimatedHours / FOCUS_HOURS_PER_DAY));
  const latestPredDue = preds.reduce<Date | null>((m, p) => (!m || p.dueDate > m ? p.dueDate : m), null);
  const startInput = body.startDate !== undefined ? parseISODate(body.startDate) : undefined;
  const dueInput = body.dueDate !== undefined ? parseISODate(body.dueDate) : undefined;
  if (startInput === null) throw badRequest("시작일을 YYYY-MM-DD 형식으로 입력해 주세요.");
  if (dueInput === null) throw badRequest("마감일을 YYYY-MM-DD 형식으로 입력해 주세요.");
  const startDate = startInput ?? (latestPredDue ? addDays(latestPredDue, 1) : project.startDate);
  const dueDate = dueInput ?? addDays(startDate, durationDays - 1);
  if (dueDate < startDate) throw badRequest("마감일은 시작일 이후여야 합니다.");

  const isDraft = project.status === "DRAFT";
  const created = await prisma.task.create({
    data: {
      projectId,
      epicId,
      title,
      description,
      requiredRole,
      requiredSkillsJson: JSON.stringify(requiredSkills),
      estimatedHours,
      priority,
      status: isDraft ? "DRAFT" : "BACKLOG",
      isDraft,
      assigneeId,
      matchScore: null,
      assignmentReason: assigneeId ? "리드가 직접 배정" : "",
      startDate,
      dueDate,
      predecessors: {
        create: predecessorIds.map((pid) => ({ predecessorId: pid, type: "FINISH_TO_START" })),
      },
    },
    include: taskInclude,
  });

  const warnings = await loadProjectWarnings(projectId);
  return json({ task: toTaskDTO(created), warnings }, 201);
});
