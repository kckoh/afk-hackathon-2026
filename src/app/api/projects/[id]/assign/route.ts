import { loadProjectContext, persistTaskChanges, readScheduledTasks } from "../../../../../db/project-service";
import { loadProjectTasks, sumHoursByAssignee } from "../../../../../db/queries";
import { assignAndScheduleTasks } from "../../../../../lib/assigner";
import { detectProjectWarnings } from "../../../../../lib/rebalancer";
import type { TaskDTO } from "../../../../../lib/types";
import { type IdParams, badRequest, handle, json, notFound, optionalBoolean, readJsonObject } from "../../../_lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** 재배정 대상 상태: 아직 착수 전인 태스크만 */
const REASSIGNABLE = new Set(["DRAFT", "BACKLOG"]);

/**
 * POST /api/projects/[id]/assign
 * body: { overwriteLocked?: boolean }  (detailed-design의 overwriteManual 도 허용)
 * → { tasks, warnings, reassignedCount }
 *
 * 착수 전(DRAFT/BACKLOG) 태스크를 AI로 다시 매칭·일정 배치한다.
 * 담당자 고정(locked) 태스크와 착수된 태스크는 그대로 두고, 그 공수는 해당 팀원의 기존 부하로 계산한다.
 */
export const POST = handle<IdParams>(async (req, { params }) => {
  const { id } = await params;
  const body = await readJsonObject(req);
  const overwriteLocked =
    optionalBoolean(body, "overwriteLocked", "overwriteLocked") ??
    optionalBoolean(body, "overwriteManual", "overwriteManual") ??
    false;

  const ctx = await loadProjectContext(id);
  if (!ctx) throw notFound("프로젝트를 찾을 수 없습니다.");
  if (ctx.project.status === "ARCHIVED") throw badRequest("보관된 프로젝트는 재배정할 수 없습니다.");
  if (ctx.members.length === 0) throw badRequest("참여 팀원이 없습니다.");

  const isTarget = (t: TaskDTO) => REASSIGNABLE.has(t.status) && (overwriteLocked || !t.locked);
  const targets = ctx.tasks.filter(isTarget);
  const fixed = ctx.tasks.filter((t) => !isTarget(t) && t.status !== "DONE");

  let reassignedCount = 0;
  if (targets.length > 0) {
    // 고정 태스크의 공수 = 해당 팀원의 기존 부하
    const existing = { ...ctx.existingActiveHours };
    for (const [memberId, hours] of Object.entries(sumHoursByAssignee(fixed))) {
      existing[memberId] = (existing[memberId] ?? 0) + hours;
    }

    const targetIds = new Set(targets.map((t) => t.id));
    const plannedInput = targets.map((t) => {
      const deps = t.predecessorIds.filter((p) => targetIds.has(p));
      return {
        ...t,
        tempId: t.id,
        epicTempId: t.epicId ?? "",
        dependsOnTempIds: deps,
        predecessorIds: deps,
        // overwriteLocked 로 다시 매칭할 때는 기존 배정을 비우고 넘긴다
        assigneeId: null,
        matchScore: null,
      };
    });

    type AssignTasks = Parameters<typeof assignAndScheduleTasks>[0]["tasks"];
    const result = assignAndScheduleTasks({
      tasks: plannedInput as unknown as AssignTasks,
      members: ctx.members,
      existingActiveHours: existing,
      startDate: ctx.startDate,
      targetEndDate: ctx.targetEndDate,
      planningMode: ctx.constraints.planningMode,
    });
    const scheduled = readScheduledTasks(result?.tasks);

    // locked 태스크도 overwriteLocked 일 때는 담당자를 바꿀 수 있도록 before 의 locked 를 해제해서 비교
    const before = targets.map((t) => ({ ...t, locked: false }));
    const after = targets.map((t) => {
      const s = scheduled.get(t.id);
      return s ? { id: t.id, ...s } : { id: t.id };
    });
    const memberIds = new Set(ctx.members.map((m) => m.id));
    reassignedCount = await persistTaskChanges(before, after, memberIds);
  }

  const tasks = await loadProjectTasks(id);
  const warnings = detectProjectWarnings(tasks, ctx.members, ctx.existingActiveHours, ctx.targetEndDate);
  return json({ tasks, warnings, reassignedCount });
});
