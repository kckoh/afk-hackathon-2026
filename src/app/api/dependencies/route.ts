import { prisma } from "../../../db/client";
import { loadProjectWarnings, wouldCreateCycle } from "../../../db/project-service";
import { badRequest, conflict, handle, json, notFound, readJsonObject, requireString } from "../_lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/dependencies → 201 { dependency, warnings }
 * body: { predecessorId, successorId }  (선행 태스크 종료 후 후행 태스크 시작, FINISH_TO_START)
 * - 순환 의존성이 생기면 409
 * - 이미 같은 의존성이 있으면 409
 */
export const POST = handle(async (req: Request) => {
  const body = await readJsonObject(req);
  const predecessorId = requireString(body, "predecessorId", "선행 태스크 ID", 100);
  const successorId = requireString(body, "successorId", "후행 태스크 ID", 100);
  if (predecessorId === successorId) throw badRequest("태스크는 자기 자신을 선행 태스크로 가질 수 없습니다.");

  const [pred, succ] = await Promise.all([
    prisma.task.findUnique({ where: { id: predecessorId }, select: { id: true, projectId: true, title: true } }),
    prisma.task.findUnique({ where: { id: successorId }, select: { id: true, projectId: true, title: true } }),
  ]);
  if (!pred) throw notFound("선행 태스크를 찾을 수 없습니다.");
  if (!succ) throw notFound("후행 태스크를 찾을 수 없습니다.");
  if (pred.projectId !== succ.projectId) throw badRequest("같은 프로젝트의 태스크끼리만 의존성을 연결할 수 있습니다.");

  const edges = await prisma.taskDependency.findMany({
    where: { successor: { projectId: succ.projectId } },
    select: { predecessorId: true, successorId: true },
  });
  if (edges.some((e) => e.predecessorId === predecessorId && e.successorId === successorId)) {
    throw conflict("이미 연결된 의존성입니다.");
  }
  if (wouldCreateCycle(edges, predecessorId, successorId)) {
    throw conflict(`순환 의존성이 발생합니다. "${succ.title}" 이(가) 이미 "${pred.title}" 보다 먼저 끝나야 합니다.`, {
      predecessorId,
      successorId,
    });
  }

  const dependency = await prisma.taskDependency.create({
    data: { predecessorId, successorId, type: "FINISH_TO_START" },
  });
  const warnings = await loadProjectWarnings(succ.projectId);
  return json(
    {
      dependency: {
        id: dependency.id,
        predecessorId: dependency.predecessorId,
        successorId: dependency.successorId,
        type: dependency.type,
      },
      warnings,
    },
    201,
  );
});
