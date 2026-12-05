import { prisma } from "../../../../db/client";
import { toISODate } from "../../../../db/mappers";
import { loadProjectContext, toProjectJSON } from "../../../../db/project-service";
import { detectProjectWarnings } from "../../../../lib/rebalancer";
import { buildWorkloadHeatmap } from "../../../../lib/analytics";
import { type IdParams, handle, json, notFound } from "../../_lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * GET /api/projects/[id]
 * → { project, members, milestones, epics, tasks, dependencies, warnings, workload, existingActiveHours }
 */
export const GET = handle<IdParams>(async (_req, { params }) => {
  const { id } = await params;
  const ctx = await loadProjectContext(id);
  if (!ctx) throw notFound("프로젝트를 찾을 수 없습니다.");

  const [milestones, epics, dependencies] = await Promise.all([
    prisma.milestone.findMany({ where: { projectId: id }, orderBy: { orderIndex: "asc" } }),
    prisma.epic.findMany({ where: { projectId: id }, orderBy: { orderIndex: "asc" } }),
    prisma.taskDependency.findMany({ where: { successor: { projectId: id } } }),
  ]);

  const warnings = detectProjectWarnings(ctx.tasks, ctx.members, ctx.existingActiveHours, ctx.targetEndDate);
  const workload = buildWorkloadHeatmap(ctx.tasks, ctx.otherActiveTasks, ctx.members, ctx.startDate, ctx.targetEndDate);

  return json({
    project: toProjectJSON(ctx.project),
    members: ctx.members,
    milestones: milestones.map((m) => ({
      id: m.id,
      projectId: m.projectId,
      title: m.title,
      targetDate: toISODate(m.targetDate),
      orderIndex: m.orderIndex,
    })),
    epics: epics.map((e) => ({
      id: e.id,
      projectId: e.projectId,
      milestoneId: e.milestoneId,
      title: e.title,
      description: e.description,
      priority: e.priority,
      orderIndex: e.orderIndex,
    })),
    tasks: ctx.tasks,
    dependencies: dependencies.map((d) => ({
      id: d.id,
      predecessorId: d.predecessorId,
      successorId: d.successorId,
      type: d.type,
    })),
    warnings,
    workload,
    existingActiveHours: ctx.existingActiveHours,
  });
});

/** DELETE /api/projects/[id] → { deleted: true } (마일스톤·에픽·태스크·의존성 연쇄 삭제) */
export const DELETE = handle<IdParams>(async (_req, { params }) => {
  const { id } = await params;
  const existing = await prisma.project.findUnique({ where: { id }, select: { id: true } });
  if (!existing) throw notFound("프로젝트를 찾을 수 없습니다.");
  await prisma.project.delete({ where: { id } });
  return json({ deleted: true });
});
