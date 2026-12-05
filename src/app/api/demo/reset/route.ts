import { prisma } from "../../../../db/client";
import { resetDemoData } from "../../../../db/demo-seed";
import { handle, json } from "../../_lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/demo/reset → { ok: true, members, projects, tasks }
 * 모든 데이터를 지우고 기본 팀원 7명 + 진행 중 샘플 프로젝트 1개로 되돌린다.
 */
export const POST = handle(async () => {
  const result = await resetDemoData(prisma);
  return json({ ok: true, ...result });
});
