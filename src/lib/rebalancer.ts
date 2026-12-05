import { addBusinessDays, nextBusinessDay } from "./assigner";
import type {
  MemberDTO,
  MemberRole,
  Priority,
  ProjectWarning,
  RebalancePreview,
  RebalanceProposal,
  TaskDTO,
} from "./types";

const PRIORITY_ASC: Record<Priority, number> = {
  LOW: 1,
  MEDIUM: 2,
  HIGH: 3,
  URGENT: 4,
};

function parseUtcDate(iso: string): Date {
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? new Date("2026-01-05T00:00:00Z") : d;
}

function formatUtcDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function addCalendarDays(d: Date, days: number): Date {
  const next = new Date(d.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function computeProjectWeeks(tasks: TaskDTO[], targetEndDate: string): number {
  let minStart = targetEndDate;
  let maxEnd = targetEndDate;
  for (const t of tasks) {
    if (t.startDate && t.startDate < minStart) minStart = t.startDate;
    if (t.dueDate && t.dueDate > maxEnd) maxEnd = t.dueDate;
  }
  const s = parseUtcDate(minStart).getTime();
  const e = parseUtcDate(maxEnd).getTime();
  const days = e > s ? Math.round((e - s) / 86400000) + 1 : 7;
  return Math.max(1, Math.ceil(days / 7));
}

function isRoleCompatible(memberRole: MemberRole, requiredRole: MemberRole): boolean {
  if (memberRole === requiredRole) return true;
  if (memberRole === "FULLSTACK" && (requiredRole === "FRONTEND" || requiredRole === "BACKEND")) return true;
  if (memberRole === "FRONTEND" && requiredRole === "DESIGN") return true;
  if (memberRole === "DESIGN" && requiredRole === "FRONTEND") return true;
  if (memberRole === "PM" && requiredRole === "QA") return true;
  if (memberRole === "QA" && requiredRole === "PM") return true;
  return false;
}

/**
 * 프로젝트의 인원 과부하, 의존성 일정 충돌, 목표 마감일 초과, 미배정 태스크 경고를 탐지한다.
 */
export function detectProjectWarnings(
  tasks: TaskDTO[],
  members: MemberDTO[],
  existingActiveHours: Record<string, number>,
  targetEndDate: string,
): ProjectWarning[] {
  const warnings: ProjectWarning[] = [];
  const projectWeeks = computeProjectWeeks(tasks, targetEndDate);
  const taskById = new Map(tasks.map((t) => [t.id, t]));

  const hoursByMember: Record<string, number> = {};
  for (const m of members) {
    hoursByMember[m.id] = existingActiveHours[m.id] ?? 0;
  }
  for (const t of tasks) {
    if (t.status === "DONE") continue;
    if (t.assigneeId) {
      hoursByMember[t.assigneeId] = (hoursByMember[t.assigneeId] ?? 0) + t.estimatedHours;
    } else {
      warnings.push({
        id: `warn_unassigned_${t.id}`,
        level: "WARNING",
        message: `'${t.title}' 태스크에 담당자가 배정되지 않았습니다.`,
        taskId: t.id,
      });
    }
  }

  for (const m of members) {
    const cap = Math.max(1, m.weeklyCapacityHours * projectWeeks);
    const used = hoursByMember[m.id] ?? 0;
    const util = used / cap;
    const pct = Math.round(util * 100);
    if (util > 1.0) {
      warnings.push({
        id: `warn_overload_${m.id}`,
        level: "OVERLOAD",
        message: `${m.name}님의 워크로드 부하율이 ${pct}%로 가용 한도(100%)를 초과했습니다.`,
        memberId: m.id,
      });
    } else if (util > 0.85) {
      warnings.push({
        id: `warn_highload_${m.id}`,
        level: "WARNING",
        message: `${m.name}님의 워크로드 부하율이 ${pct}%로 주의 단계(85% 초과)입니다.`,
        memberId: m.id,
      });
    }
  }

  for (const t of tasks) {
    for (const predId of t.predecessorIds) {
      const pred = taskById.get(predId);
      if (pred && pred.dueDate > t.startDate) {
        warnings.push({
          id: `warn_dep_${pred.id}_${t.id}`,
          level: "DEPENDENCY_CONFLICT",
          message: `의존성 충돌: '${pred.title}' 마감일(${pred.dueDate})이 후속 '${t.title}' 시작일(${t.startDate})보다 늦습니다.`,
          taskId: t.id,
        });
      }
    }
    if (t.status !== "DONE" && t.dueDate > targetEndDate) {
      warnings.push({
        id: `warn_deadline_${t.id}`,
        level: "DEADLINE_EXCEEDED",
        message: `'${t.title}' 마감일(${t.dueDate})이 프로젝트 목표 마감일(${targetEndDate})을 초과했습니다.`,
        taskId: t.id,
      });
    }
  }

  return warnings;
}

/**
 * 과부하/충돌 해소를 위한 원클릭 리밸런싱 제안(REASSIGN -> RESCHEDULE)과 Before/After 지표를 생성한다.
 */
export function buildRebalancePreview(
  tasks: TaskDTO[],
  members: MemberDTO[],
  existingActiveHours: Record<string, number>,
  targetEndDate: string,
): RebalancePreview {
  const projectWeeks = computeProjectWeeks(tasks, targetEndDate);
  const capByMember: Record<string, number> = {};
  const beforeHours: Record<string, number> = {};
  const simHours: Record<string, number> = {};

  for (const m of members) {
    capByMember[m.id] = Math.max(1, m.weeklyCapacityHours * projectWeeks);
    beforeHours[m.id] = existingActiveHours[m.id] ?? 0;
  }

  for (const t of tasks) {
    if (t.status !== "DONE" && t.assigneeId && beforeHours[t.assigneeId] !== undefined) {
      beforeHours[t.assigneeId] += t.estimatedHours;
    }
  }

  for (const m of members) {
    simHours[m.id] = beforeHours[m.id];
  }

  const proposals: RebalanceProposal[] = [];
  const proposedTaskIds = new Set<string>();
  let propSeq = 1;
  const memberById = new Map(members.map((m) => [m.id, m]));

  // 전략 1: 과부하 인원의 잠금 해제 태스크를 여유 인원에게 재배정 (REASSIGN)
  const overloaded = members.filter((m) => simHours[m.id] / capByMember[m.id] > 1.0);
  for (const m of overloaded) {
    const candidates = tasks
      .filter((t) => t.assigneeId === m.id && !t.locked && t.status !== "DONE" && !proposedTaskIds.has(t.id))
      .sort((a, b) => PRIORITY_ASC[a.priority] - PRIORITY_ASC[b.priority]);

    for (const t of candidates) {
      if (simHours[m.id] / capByMember[m.id] <= 1.0) break;

      const alt = members
        .filter((other) => {
          if (other.id === m.id) return false;
          if (!isRoleCompatible(other.role, t.requiredRole)) return false;
          return (simHours[other.id] + t.estimatedHours) / capByMember[other.id] <= 0.95;
        })
        .sort((a, b) => {
          const exactA = a.role === t.requiredRole ? 0 : 1;
          const exactB = b.role === t.requiredRole ? 0 : 1;
          if (exactA !== exactB) return exactA - exactB;
          return simHours[a.id] / capByMember[a.id] - simHours[b.id] / capByMember[b.id];
        })[0];

      if (!alt) continue;

      simHours[m.id] -= t.estimatedHours;
      simHours[alt.id] += t.estimatedHours;
      proposedTaskIds.add(t.id);

      const afterPct = Math.round((simHours[alt.id] / capByMember[alt.id]) * 100);
      proposals.push({
        id: `prop_${propSeq++}`,
        type: "REASSIGN",
        taskId: t.id,
        taskTitle: t.title,
        fromAssigneeId: m.id,
        toAssigneeId: alt.id,
        fromStartDate: t.startDate,
        toStartDate: t.startDate,
        fromDueDate: t.dueDate,
        toDueDate: t.dueDate,
        reason: `${m.name}님 과부하 해소를 위해 ${alt.name}님(예상 부하율 ${afterPct}%)에게 재배정`,
      });
    }
  }

  // 전략 2: 재배정 후에도 과부하가 남으면 하위 우선순위 태스크 일정 순연 (RESCHEDULE)
  for (const m of members) {
    if (simHours[m.id] / capByMember[m.id] <= 1.0) continue;

    const candidates = tasks
      .filter((t) => t.assigneeId === m.id && !t.locked && t.status !== "DONE" && !proposedTaskIds.has(t.id))
      .sort((a, b) => PRIORITY_ASC[a.priority] - PRIORITY_ASC[b.priority]);

    for (const t of candidates) {
      if (simHours[m.id] / capByMember[m.id] <= 1.0) break;

      const durationDays = Math.max(1, Math.ceil(t.estimatedHours / 6));
      const shiftedStart = nextBusinessDay(addCalendarDays(parseUtcDate(t.startDate), 7));
      const shiftedDue = addBusinessDays(shiftedStart, durationDays - 1);

      simHours[m.id] = Math.max(existingActiveHours[m.id] ?? 0, simHours[m.id] - t.estimatedHours);
      proposedTaskIds.add(t.id);

      proposals.push({
        id: `prop_${propSeq++}`,
        type: "RESCHEDULE",
        taskId: t.id,
        taskTitle: t.title,
        fromAssigneeId: m.id,
        toAssigneeId: m.id,
        fromStartDate: t.startDate,
        toStartDate: formatUtcDate(shiftedStart),
        fromDueDate: t.dueDate,
        toDueDate: formatUtcDate(shiftedDue),
        reason: `${memberById.get(m.id)?.name ?? "담당자"}님 주간 부하 분산을 위해 차주(${formatUtcDate(shiftedStart)})로 일정 순연`,
      });
    }
  }

  // 전략 2-b: 의존성 충돌이 남아있으면 후속 태스크 시작일을 선행 마감일 이후로 조정
  const taskById = new Map(tasks.map((t) => [t.id, t]));
  for (const t of tasks) {
    if (proposedTaskIds.has(t.id) || t.locked || t.status === "DONE") continue;
    let latestPredDue = "";
    for (const pid of t.predecessorIds) {
      const pred = taskById.get(pid);
      if (pred && pred.dueDate > t.startDate && pred.dueDate > latestPredDue) {
        latestPredDue = pred.dueDate;
      }
    }
    if (latestPredDue) {
      const durationDays = Math.max(1, Math.ceil(t.estimatedHours / 6));
      const nextStart = nextBusinessDay(addCalendarDays(parseUtcDate(latestPredDue), 1));
      const nextDue = addBusinessDays(nextStart, durationDays - 1);
      proposedTaskIds.add(t.id);
      proposals.push({
        id: `prop_${propSeq++}`,
        type: "RESCHEDULE",
        taskId: t.id,
        taskTitle: t.title,
        fromAssigneeId: t.assigneeId,
        toAssigneeId: t.assigneeId,
        fromStartDate: t.startDate,
        toStartDate: formatUtcDate(nextStart),
        fromDueDate: t.dueDate,
        toDueDate: formatUtcDate(nextDue),
        reason: `선행 태스크 마감일(${latestPredDue})과의 일정 충돌 해소를 위해 시작일 조정`,
      });
    }
  }

  const memberMetrics = members.map((m) => ({
    memberId: m.id,
    beforeHours: beforeHours[m.id],
    afterHours: simHours[m.id],
    capacityHours: capByMember[m.id],
  }));

  const beforePeakUtilization =
    memberMetrics.length === 0
      ? 0
      : Math.max(...memberMetrics.map((mm) => Math.round((mm.beforeHours / mm.capacityHours) * 100)));
  const afterPeakUtilization =
    memberMetrics.length === 0
      ? 0
      : Math.max(...memberMetrics.map((mm) => Math.round((mm.afterHours / mm.capacityHours) * 100)));

  return {
    proposals,
    beforePeakUtilization,
    afterPeakUtilization,
    memberMetrics,
  };
}

/**
 * 선택된 리밸런싱 제안을 태스크 목록에 반영하고, 후속 의존성 일정을 연쇄 보정한다.
 */
export function applyRebalanceProposals(
  tasks: TaskDTO[],
  proposals: RebalanceProposal[],
  selectedIds: string[],
  members: MemberDTO[],
  _startDate: string,
): TaskDTO[] {
  const selectedSet = new Set(selectedIds);
  const memberById = new Map(members.map((m) => [m.id, m]));
  const proposalByTaskId = new Map<string, RebalanceProposal>();

  for (const p of proposals) {
    if (selectedSet.has(p.id)) {
      proposalByTaskId.set(p.taskId, p);
    }
  }

  const nextTasks = tasks.map((t) => {
    const p = proposalByTaskId.get(t.id);
    if (!p) return { ...t };
    if (p.type === "REASSIGN") {
      const targetMember = p.toAssigneeId ? memberById.get(p.toAssigneeId) : undefined;
      return {
        ...t,
        assigneeId: p.toAssigneeId,
        assignmentReason: p.reason || (targetMember ? `${targetMember.name}님에게 리밸런싱 재배정` : t.assignmentReason),
      };
    }
    return {
      ...t,
      startDate: p.toStartDate,
      dueDate: p.toDueDate,
    };
  });

  // 후속 태스크 일정 연쇄 보정 (선행 종료일 다음 근무일 이후로 시작하도록 보장)
  const byId = new Map(nextTasks.map((t) => [t.id, t]));
  let changed = true;
  let guard = 0;
  while (changed && guard < nextTasks.length) {
    changed = false;
    guard += 1;
    for (const t of nextTasks) {
      for (const pid of t.predecessorIds) {
        const pred = byId.get(pid);
        if (pred && pred.dueDate >= t.startDate) {
          const durationDays = Math.max(1, Math.ceil(t.estimatedHours / 6));
          const minStart = nextBusinessDay(addCalendarDays(parseUtcDate(pred.dueDate), 1));
          const minDue = addBusinessDays(minStart, durationDays - 1);
          t.startDate = formatUtcDate(minStart);
          t.dueDate = formatUtcDate(minDue);
          changed = true;
        }
      }
    }
  }

  return nextTasks;
}
