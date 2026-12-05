import { prisma } from "../../../db/client";
import { PLANNING_MODES, addDays, isOneOf, parseISODate, toISODate } from "../../../db/mappers";
import { getExistingActiveHours, loadAllMembers, loadProjectTasks } from "../../../db/queries";
import { readScheduledTasks } from "../../../db/project-service";
import { generatePlanFromPrd, removeDependencyCycles } from "../../../lib/planner";
import { assignAndScheduleTasks } from "../../../lib/assigner";
import { detectProjectWarnings } from "../../../lib/rebalancer";
import type { GenerationMode, MemberRole, PlanningMode } from "../../../lib/types";
import {
  HttpError,
  badRequest,
  handle,
  json,
  optionalStringArray,
  readJsonObject,
  requireString,
} from "../_lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const DONE = "DONE";

/** GET /api/projects → { projects: ProjectSummary[] } */
export const GET = handle(async () => {
  const rows = await prisma.project.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      tasks: { select: { status: true, estimatedHours: true, assigneeId: true, dueDate: true } },
      _count: { select: { epics: true, milestones: true } },
    },
  });

  const projects = rows.map((p) => {
    const taskCount = p.tasks.length;
    const doneCount = p.tasks.filter((t) => t.status === DONE).length;
    const totalEstimatedHours = p.tasks.reduce((s, t) => s + t.estimatedHours, 0);
    const lastDue = p.tasks.reduce<Date | null>((m, t) => (!m || t.dueDate > m ? t.dueDate : m), null);
    return {
      id: p.id,
      title: p.title,
      status: p.status,
      generationMode: p.generationMode,
      startDate: toISODate(p.startDate),
      targetEndDate: toISODate(p.targetEndDate),
      expectedEndDate: lastDue ? toISODate(lastDue) : null,
      milestoneCount: p._count.milestones,
      epicCount: p._count.epics,
      taskCount,
      doneCount,
      unassignedCount: p.tasks.filter((t) => !t.assigneeId).length,
      totalEstimatedHours,
      progressPercent: taskCount === 0 ? 0 : Math.round((doneCount / taskCount) * 100),
      createdAt: p.createdAt.toISOString(),
    };
  });
  return json({ projects });
});

/**
 * POST /api/projects
 * 새 프로젝트 생성 + 기획 분석(planner) + 담당자 배정/일정(assigner) 초안을 한 번에 실행한다.
 * → 201 { project, generationMode, warnings, notes, taskCount }
 */
export const POST = handle(async (req: Request) => {
  const body = await readJsonObject(req);
  // detailed-design 형식({ constraints: { memberIds, planningMode } })도 함께 허용
  const constraintsIn =
    body.constraints && typeof body.constraints === "object" && !Array.isArray(body.constraints)
      ? (body.constraints as Record<string, unknown>)
      : {};

  const title = requireString(body, "title", "프로젝트명", 100);
  const prdText = requireString(body, "prdText", "기획서(PRD) 내용", 50000);
  const start = parseISODate(body.startDate);
  const end = parseISODate(body.targetEndDate);
  if (!start) throw badRequest("시작일을 YYYY-MM-DD 형식으로 입력해 주세요.");
  if (!end) throw badRequest("목표 마감일을 YYYY-MM-DD 형식으로 입력해 주세요.");
  if (end < start) throw badRequest("목표 마감일은 시작일 이후여야 합니다.");
  if (end > addDays(start, 366)) throw badRequest("프로젝트 기간은 1년을 넘을 수 없습니다.");

  const planningModeRaw = body.planningMode ?? constraintsIn.planningMode;
  if (planningModeRaw !== undefined && !isOneOf(PLANNING_MODES, planningModeRaw)) {
    throw badRequest("계획 기조는 balanced 또는 speed 중 하나여야 합니다.");
  }
  const planningMode: PlanningMode = (planningModeRaw as PlanningMode | undefined) ?? "balanced";

  const requestedIds =
    optionalStringArray(body, "memberIds", "참여 팀원") ??
    optionalStringArray(constraintsIn, "memberIds", "참여 팀원") ??
    [];

  const allMembers = await loadAllMembers();
  const members = requestedIds.length > 0 ? allMembers.filter((m) => requestedIds.includes(m.id)) : allMembers;
  if (requestedIds.length > 0 && members.length !== requestedIds.length) {
    const known = new Set(allMembers.map((m) => m.id));
    throw badRequest("존재하지 않는 팀원이 포함되어 있습니다.", {
      unknownMemberIds: requestedIds.filter((id) => !known.has(id)),
    });
  }
  if (members.length === 0) {
    throw badRequest("참여 팀원이 없습니다. 팀 관리에서 팀원을 추가하거나 데모 데이터를 초기화해 주세요.");
  }

  const startDate = toISODate(start);
  const targetEndDate = toISODate(end);
  const availableRoles = Array.from(new Set(members.map((m) => m.role))) as MemberRole[];

  // 1) 기획 분석 (키가 없거나 실패하면 planner 내부에서 로컬 폴백)
  let generated: Awaited<ReturnType<typeof generatePlanFromPrd>>;
  try {
    generated = await generatePlanFromPrd({
      prdText,
      startDate,
      targetEndDate,
      planningMode,
      availableRoles,
      apiKey: process.env.GEMINI_API_KEY?.trim() || undefined,
    });
  } catch (err) {
    console.error("[api/projects] 기획 분석 실패:", err);
    throw new HttpError(500, "기획서 분석 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.");
  }
  const { plan } = generated;
  const generationMode: GenerationMode = generated.mode === "GEMINI" ? "GEMINI" : "FALLBACK";
  const planMilestones = Array.isArray(plan?.milestones) ? plan.milestones : [];
  const planEpics = Array.isArray(plan?.epics) ? plan.epics : [];
  const planTasks = Array.isArray(plan?.tasks) ? plan.tasks : [];
  if (planTasks.length === 0) {
    throw badRequest("기획서에서 업무를 추출하지 못했습니다. 기능 목록을 헤딩(#)이나 불릿(-)으로 조금 더 구체적으로 작성해 주세요.");
  }

  // 2) 존재하지 않는 참조 제거 + 순환 의존성 제거
  const taskTempIds = new Set(planTasks.map((t) => t.tempId));
  const planned = removeDependencyCycles(
    planTasks.map((t) => {
      const deps = (Array.isArray(t.dependsOnTempIds) ? t.dependsOnTempIds : []).filter(
        (d) => d !== t.tempId && taskTempIds.has(d),
      );
      return { ...t, id: t.tempId, dependsOnTempIds: deps, predecessorIds: deps };
    }),
  );

  // 3) 담당자 매칭 + 일정 배치
  const existingActiveHours = await getExistingActiveHours();
  type AssignTasks = Parameters<typeof assignAndScheduleTasks>[0]["tasks"];
  const assigned = assignAndScheduleTasks({
    tasks: planned as unknown as AssignTasks,
    members,
    existingActiveHours,
    startDate,
    targetEndDate,
    planningMode,
  });
  const scheduled = readScheduledTasks(assigned?.tasks);
  const memberIds = new Set(members.map((m) => m.id));

  // 4) 저장
  const projectId = await prisma.$transaction(
    async (tx) => {
      const project = await tx.project.create({
        data: {
          title,
          prdText,
          constraintsJson: JSON.stringify({ memberIds: members.map((m) => m.id), planningMode }),
          startDate: start,
          targetEndDate: end,
          status: "DRAFT",
          generationMode,
        },
      });

      const milestoneIdByTemp = new Map<string, string>();
      for (const [i, ms] of planMilestones.entries()) {
        const offset = Number.isFinite(ms.targetOffsetDays) ? Math.max(0, Math.round(ms.targetOffsetDays)) : 0;
        const row = await tx.milestone.create({
          data: {
            projectId: project.id,
            title: ms.title || `M${i + 1}`,
            targetDate: addDays(start, offset),
            orderIndex: i,
          },
        });
        milestoneIdByTemp.set(ms.tempId, row.id);
      }

      const epicIdByTemp = new Map<string, string>();
      for (const [i, ep] of planEpics.entries()) {
        const row = await tx.epic.create({
          data: {
            projectId: project.id,
            milestoneId: milestoneIdByTemp.get(ep.milestoneTempId) ?? null,
            title: ep.title || `에픽 ${i + 1}`,
            description: ep.description ?? "",
            priority: ep.priority ?? "MEDIUM",
            orderIndex: i,
          },
        });
        epicIdByTemp.set(ep.tempId, row.id);
      }

      const taskIdByTemp = new Map<string, string>();
      for (const t of planned) {
        const s = scheduled.get(t.tempId);
        const taskStart = parseISODate(s?.startDate) ?? start;
        const taskDue = parseISODate(s?.dueDate) ?? taskStart;
        const assigneeId = s?.assigneeId && memberIds.has(s.assigneeId) ? s.assigneeId : null;
        const row = await tx.task.create({
          data: {
            projectId: project.id,
            epicId: epicIdByTemp.get(t.epicTempId) ?? null,
            title: t.title,
            description: t.description ?? "",
            requiredRole: t.requiredRole,
            requiredSkillsJson: JSON.stringify(Array.isArray(t.requiredSkills) ? t.requiredSkills : []),
            estimatedHours: Number.isFinite(t.estimatedHours) && t.estimatedHours > 0 ? t.estimatedHours : 8,
            priority: t.priority ?? "MEDIUM",
            status: "DRAFT",
            assigneeId,
            matchScore: assigneeId ? (s?.matchScore ?? null) : null,
            assignmentReason: assigneeId ? (s?.assignmentReason ?? "") : "적합한 담당자를 찾지 못했습니다. 직접 배정해 주세요.",
            startDate: taskStart,
            dueDate: taskDue < taskStart ? taskStart : taskDue,
            isDraft: true,
          },
        });
        taskIdByTemp.set(t.tempId, row.id);
      }

      const seen = new Set<string>();
      for (const t of planned) {
        const successorId = taskIdByTemp.get(t.tempId);
        if (!successorId) continue;
        for (const predTemp of t.predecessorIds) {
          const predecessorId = taskIdByTemp.get(predTemp);
          const key = `${predecessorId}->${successorId}`;
          if (!predecessorId || predecessorId === successorId || seen.has(key)) continue;
          seen.add(key);
          await tx.taskDependency.create({ data: { predecessorId, successorId, type: "FINISH_TO_START" } });
        }
      }
      return project.id;
    },
    { timeout: 30_000 },
  );

  // 5) 저장된 결과 기준으로 경고 계산
  const tasks = await loadProjectTasks(projectId);
  const warnings = detectProjectWarnings(tasks, members, existingActiveHours, targetEndDate);

  return json(
    {
      project: { id: projectId, title, status: "DRAFT", generationMode, startDate, targetEndDate },
      generationMode,
      warnings,
      notes: Array.isArray(generated.notes) ? generated.notes : [],
      taskCount: tasks.length,
    },
    201,
  );
});
