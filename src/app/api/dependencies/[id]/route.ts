import { prisma } from "../../../../db/client";
import { type IdParams, handle, json, notFound } from "../../_lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** DELETE /api/dependencies/[id] → { deleted: true } */
export const DELETE = handle<IdParams>(async (_req, { params }) => {
  const { id } = await params;
  const existing = await prisma.taskDependency.findUnique({ where: { id }, select: { id: true } });
  if (!existing) throw notFound("의존성을 찾을 수 없습니다.");
  await prisma.taskDependency.delete({ where: { id } });
  return json({ deleted: true });
});
