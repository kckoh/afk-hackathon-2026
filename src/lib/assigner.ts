import type {
  MemberDTO,
  MemberRole,
  PlannedTask,
  PlanningMode,
  Priority,
  ProjectWarning,
  ScheduledTask,
} from "./types";

export interface AssignAndScheduleInput {
  tasks: PlannedTask[];
  members: MemberDTO[];
  existingActiveHours: Record<string, number>;
  startDate: string;
  targetEndDate: string;
  planningMode: PlanningMode;
}

export interface AssignAndScheduleResult {
  tasks: ScheduledTask[];
  warnings: ProjectWarning[];
}

const PRIORITY_WEIGHT: Record<Priority, number> = {
  URGENT: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

const ROLE_LABEL: Record<MemberRole, string> = {
  PM: "PM",
  DESIGN: "디자인",
  FRONTEND: "프론트엔드",
  BACKEND: "백엔드",
  FULLSTACK: "풀스택",
  QA: "QA",
  DEVOPS: "데브옵스",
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

function isWeekend(d: Date): boolean {
  const day = d.getUTCDay();
  return day === 0 || day === 6;
}

/** 주말을 건너뛰고 가장 가까운 근무일(월~금)을 반환한다. */
export function nextBusinessDay(d: Date): Date {
  let cur = new Date(d.getTime());
  while (isWeekend(cur)) {
    cur = addCalendarDays(cur, 1);
  }
  return cur;
}

/** 시작일(근무일) 포함 `businessDays`일차 근무일을 반환한다. */
export function addBusinessDays(start: Date, additionalBusinessDays: number): Date {
  let cur = nextBusinessDay(start);
  let remaining = Math.max(0, additionalBusinessDays);
  while (remaining > 0) {
    cur = addCalendarDays(cur, 1);
    if (!isWeekend(cur)) {
      remaining -= 1;
    }
  }
  return cur;
}

function diffDaysInclusive(startIso: string, endIso: string): number {
  const s = parseUtcDate(startIso).getTime();
  const e = parseUtcDate(endIso).getTime();
  if (e <= s) return 1;
  return Math.round((e - s) / 86400000) + 1;
}

function getRoleScore(memberRole: MemberRole, requiredRole: MemberRole): { score: number; label: string } {
  if (memberRole === requiredRole) {
    return { score: 40, label: `${ROLE_LABEL[requiredRole]} 직무 일치` };
  }
  if (memberRole === "FULLSTACK" && (requiredRole === "FRONTEND" || requiredRole === "BACKEND")) {
    return { score: 32, label: `풀스택으로 ${ROLE_LABEL[requiredRole]} 업무 수행 가능` };
  }
  const adjacentPairs: [MemberRole, MemberRole][] = [
    ["PM", "QA"],
    ["DESIGN", "FRONTEND"],
    ["BACKEND", "DEVOPS"],
    ["FULLSTACK", "QA"],
  ];
  const isAdjacent = adjacentPairs.some(
    ([a, b]) => (memberRole === a && requiredRole === b) || (memberRole === b && requiredRole === a),
  );
  if (isAdjacent) {
    return { score: 15, label: `인접 직무(${ROLE_LABEL[memberRole]}) 지원` };
  }
  return { score: 0, label: `타 직무(${ROLE_LABEL[memberRole]}) 임시 배정` };
}

function getSkillScore(memberSkills: string[], requiredSkills: string[]): { score: number; matched: string[]; ratioPct: number } {
  if (requiredSkills.length === 0) {
    return { score: 25, matched: [], ratioPct: 100 };
  }
  const lowerMember = new Set(memberSkills.map((s) => s.trim().toLowerCase()));
  const matched = requiredSkills.filter((s) => lowerMember.has(s.trim().toLowerCase()));
  const ratio = matched.length / requiredSkills.length;
  return {
    score: 35 * ratio,
    matched,
    ratioPct: Math.round(ratio * 100),
  };
}

function getWorkloadScore(projectedUtil: number): number {
  if (projectedUtil <= 0.8) return 25;
  if (projectedUtil <= 1.0) {
    return 25 * (1 - (projectedUtil - 0.8) / 0.2) * 0.6 + 10;
  }
  return -20;
}

/**
 * 위상 정렬 + 우선순위 순으로 태스크에 최적 담당자를 배정하고 근무일 기준 일정을 배치한다.
 */
export function assignAndScheduleTasks(input: AssignAndScheduleInput): AssignAndScheduleResult {
  const { tasks, members, existingActiveHours, startDate, targetEndDate, planningMode } = input;
  const projectStart = nextBusinessDay(parseUtcDate(startDate));
  const totalDays = diffDaysInclusive(startDate, targetEndDate);
  const projectWeeks = Math.max(1, Math.ceil(totalDays / 7));

  const usedHours: Record<string, number> = {};
  const totalCap: Record<string, number> = {};
  for (const m of members) {
    usedHours[m.id] = existingActiveHours[m.id] ?? 0;
    totalCap[m.id] = Math.max(1, m.weeklyCapacityHours * projectWeeks);
  }

  // 위상 정렬 준비 (Kahn's algorithm)
  const taskById = new Map(tasks.map((t) => [t.tempId, t]));
  const inDegree = new Map<string, number>();
  const adj = new Map<string, string[]>();
  for (const t of tasks) {
    const validPreds = (t.dependsOnTempIds ?? []).filter((pid) => pid !== t.tempId && taskById.has(pid));
    inDegree.set(t.tempId, validPreds.length);
    for (const pid of validPreds) {
      adj.set(pid, [...(adj.get(pid) ?? []), t.tempId]);
    }
  }

  const ready: PlannedTask[] = tasks
    .filter((t) => (inDegree.get(t.tempId) ?? 0) === 0)
    .sort((a, b) => PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority]);

  const ordered: PlannedTask[] = [];
  const visited = new Set<string>();
  while (ready.length > 0) {
    const cur = ready.shift()!;
    if (visited.has(cur.tempId)) continue;
    visited.add(cur.tempId);
    ordered.push(cur);

    for (const nextId of adj.get(cur.tempId) ?? []) {
      const deg = (inDegree.get(nextId) ?? 0) - 1;
      inDegree.set(nextId, deg);
      if (deg <= 0 && !visited.has(nextId)) {
        const nextTask = taskById.get(nextId);
        if (nextTask) {
          ready.push(nextTask);
          ready.sort((a, b) => PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority]);
        }
      }
    }
  }

  // 혹시 남은 태스크(이상 그래프 대비)가 있으면 추가
  for (const t of tasks) {
    if (!visited.has(t.tempId)) ordered.push(t);
  }

  const scheduledMap = new Map<string, ScheduledTask>();
  const warnings: ProjectWarning[] = [];

  for (const t of ordered) {
    // 1) 일정 배치: 선행 태스크 종료일 다음 근무일
    let taskStart = projectStart;
    for (const pid of t.dependsOnTempIds ?? []) {
      const predSched = scheduledMap.get(pid);
      if (predSched) {
        const afterPred = nextBusinessDay(addCalendarDays(parseUtcDate(predSched.dueDate), 1));
        if (afterPred > taskStart) taskStart = afterPred;
      }
    }
    const durationDays = Math.max(1, Math.ceil(t.estimatedHours / 6));
    const taskDue = addBusinessDays(taskStart, durationDays - 1);
    const startIso = formatUtcDate(taskStart);
    const dueIso = formatUtcDate(taskDue);

    if (dueIso > targetEndDate) {
      warnings.push({
        id: `warn_deadline_${t.tempId}`,
        level: "DEADLINE_EXCEEDED",
        message: `'${t.title}'의 예정 마감일(${dueIso})이 목표 마감일(${targetEndDate})을 초과합니다.`,
        taskId: t.tempId,
      });
    }

    // 2) 담당자 배정
    if (members.length === 0) {
      scheduledMap.set(t.tempId, {
        tempId: t.tempId,
        assigneeId: null,
        matchScore: null,
        assignmentReason: "배정 가능한 팀원이 없습니다.",
        startDate: startIso,
        dueDate: dueIso,
      });
      continue;
    }

    let bestMember = members[0];
    let bestScore = -Infinity;
    let bestReason = "";
    let bestDisplayScore = 0;

    for (const m of members) {
      const cap = totalCap[m.id];
      const projectedUtil = (usedHours[m.id] + t.estimatedHours) / cap;
      const roleInfo = getRoleScore(m.role, t.requiredRole);
      const skillInfo = getSkillScore(m.skills, t.requiredSkills);
      const workloadScore = getWorkloadScore(projectedUtil);

      const modeBonus =
        planningMode === "balanced"
          ? Math.max(-1, 1 - projectedUtil) * 10
          : (roleInfo.score + skillInfo.score) * 0.1;

      const rawTotal = roleInfo.score + skillInfo.score + workloadScore + modeBonus;
      const displayScore = Math.max(0, Math.min(100, Math.round(roleInfo.score + skillInfo.score + Math.max(0, workloadScore))));

      if (rawTotal > bestScore) {
        bestScore = rawTotal;
        bestMember = m;
        bestDisplayScore = displayScore;

        const utilPct = Math.round(projectedUtil * 100);
        const skillText =
          skillInfo.matched.length > 0
            ? `필요 스킬(${skillInfo.matched.join(", ")}) ${skillInfo.ratioPct}% 보유`
            : t.requiredSkills.length === 0
              ? "스킬 제약 없음"
              : "보유 스킬 보완 필요";
        bestReason = `${roleInfo.label} · ${skillText} · 배정 후 부하율 ${utilPct}%`;
      }
    }

    usedHours[bestMember.id] += t.estimatedHours;

    scheduledMap.set(t.tempId, {
      tempId: t.tempId,
      assigneeId: bestMember.id,
      matchScore: bestDisplayScore,
      assignmentReason: bestReason,
      startDate: startIso,
      dueDate: dueIso,
    });
  }

  for (const m of members) {
    const util = usedHours[m.id] / totalCap[m.id];
    if (util > 1.0) {
      warnings.push({
        id: `warn_overload_${m.id}`,
        level: "OVERLOAD",
        message: `${m.name}님의 배정 부하율이 ${Math.round(util * 100)}%로 과부하 상태입니다.`,
        memberId: m.id,
      });
    }
  }

  return {
    tasks: tasks.map((t) => scheduledMap.get(t.tempId)!),
    warnings,
  };
}
