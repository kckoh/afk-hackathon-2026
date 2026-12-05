import { loadProjectContext, persistTaskChanges } from "../../../../../db/project-service";
import { loadProjectTasks } from "../../../../../db/queries";
import { applyRebalanceProposals, buildRebalancePreview, detectProjectWarnings } from "../../../../../lib/rebalancer";
import type { RebalanceProposal } from "../../../../../lib/types";
import {
  type IdParams,
  badRequest,
  conflict,
  handle,
  json,
  notFound,
  optionalStringArray,
  readJsonObject,
} from "../../../_lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function isProposal(v: unknown): v is RebalanceProposal {
  if (!v || typeof v !== "object") return false;
  const p = v as Record<string, unknown>;
  return (
    typeof p.id === "string" &&
    typeof p.taskId === "string" &&
    (p.type === "REASSIGN" || p.type === "RESCHEDULE")
  );
}

/**
 * POST /api/projects/[id]/rebalance
 * - 미리보기: { "mode": "preview" } → { preview: RebalancePreview }
 * - 적용:     { "mode": "apply", "proposalIds": ["prop_1"], "proposals"?: RebalanceProposal[] }
 *             → { tasks, warnings, appliedCount }
 *
 * 적용 시 미리보기에서 받은 proposals 를 그대로 다시 보내면 그 제안을 사용하고,
 * 생략하면 서버에서 현재 상태로 제안을 다시 계산해 proposalIds 와 매칭한다.
 */
export const POST = handle<IdParams>(async (req, { params }) => {
  const { id } = await params;
  const body = await readJsonObject(req);
  const mode = body.mode ?? "preview";
  if (mode !== "preview" && mode !== "apply") {
    throw badRequest("mode 는 preview 또는 apply 여야 합니다.");
  }

  const ctx = await loadProjectContext(id);
  if (!ctx) throw notFound("프로젝트를 찾을 수 없습니다.");

  if (mode === "preview") {
    const preview = buildRebalancePreview(ctx.tasks, ctx.members, ctx.existingActiveHours, ctx.targetEndDate);
    return json({ preview });
  }

  // ---- apply ----
  const proposalIds = optionalStringArray(body, "proposalIds", "적용할 제안 목록") ?? [];
  if (proposalIds.length === 0) throw badRequest("적용할 리밸런싱 제안을 1개 이상 선택해 주세요.");

  let proposals: RebalanceProposal[];
  if (Array.isArray(body.proposals)) {
    if (!body.proposals.every(isProposal)) throw badRequest("proposals 형식이 올바르지 않습니다.");
    const taskIds = new Set(ctx.tasks.map((t) => t.id));
    proposals = (body.proposals as RebalanceProposal[]).filter((p) => taskIds.has(p.taskId));
  } else {
    proposals = buildRebalancePreview(ctx.tasks, ctx.members, ctx.existingActiveHours, ctx.targetEndDate).proposals;
  }

  const selected = new Set(proposalIds);
  if (!proposals.some((p) => selected.has(p.id))) {
    throw conflict("선택한 제안을 찾을 수 없습니다. 프로젝트가 변경되었을 수 있으니 리밸런싱 제안을 다시 불러와 주세요.");
  }

  const updated = applyRebalanceProposals(ctx.tasks, proposals, proposalIds, ctx.members, ctx.startDate);
  const memberIds = new Set(ctx.members.map((m) => m.id));
  const appliedCount = await persistTaskChanges(ctx.tasks, updated, memberIds);

  const tasks = await loadProjectTasks(id);
  const warnings = detectProjectWarnings(tasks, ctx.members, ctx.existingActiveHours, ctx.targetEndDate);
  return json({ tasks, warnings, appliedCount });
});
