import { prisma } from "../../../../../db/client";
import { type IdParams, badRequest, handle, json, notFound } from "../../../_lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/projects/[id]/publish → { publishedCount, projectStatus }
 * 초안(isDraft) 태스크를 일괄 확정한다: DRAFT → BACKLOG, isDraft=false, 프로젝트 ACTIVE.
 * 담당자가 없는 초안 태스크가 하나라도 있으면 400.
 */
export const POST = handle<IdParams>(async (_req, { params }) => {
  const { id } = await params;
  const project = await prisma.project.findUnique({ where: { id } });
  if (!project) throw notFound("프로젝트를 찾을 수 없습니다.");
  if (project.status === "ARCHIVED") throw badRequest("보관된 프로젝트는 확정할 수 없습니다.");

  const drafts = await prisma.task.findMany({
    where: { projectId: id, isDraft: true },
    select: { id: true, title: true, assigneeId: true },
  });

  if (drafts.length === 0 && project.status === "DRAFT") {
    const total = await prisma.task.count({ where: { projectId: id } });
    if (total === 0) throw badRequest("확정할 태스크가 없습니다. 태스크를 먼저 추가해 주세요.");
  }

  const unassigned = drafts.filter((t) => !t.assigneeId);
  if (unassigned.length > 0) {
    throw badRequest(`담당자가 지정되지 않은 태스크가 ${unassigned.length}건 있습니다. 모두 배정한 뒤 확정해 주세요.`, {
      unassignedTasks: unassigned.map((t) => ({ id: t.id, title: t.title })),
    });
  }

  await prisma.$transaction([
    prisma.task.updateMany({
      where: { projectId: id, isDraft: true, status: "DRAFT" },
      data: { status: "BACKLOG", isDraft: false },
    }),
    // 상태를 이미 옮긴 초안 태스크도 확정 처리
    prisma.task.updateMany({ where: { projectId: id, isDraft: true }, data: { isDraft: false } }),
    prisma.project.update({ where: { id }, data: { status: "ACTIVE" } }),
  ]);

  return json({ publishedCount: drafts.length, projectStatus: "ACTIVE" });
});
