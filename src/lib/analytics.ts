import type { MemberDTO, Priority, TaskDTO, TaskStatus } from "./types";

const PRIORITY_DESC: Record<Priority, number> = {
  URGENT: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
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

function diffDaysInclusive(startIso: string, endIso: string): number {
  const s = parseUtcDate(startIso).getTime();
  const e = parseUtcDate(endIso).getTime();
  if (e < s) return 0;
  return Math.round((e - s) / 86400000) + 1;
}

function overlapDaysInclusive(aStart: string, aEnd: string, bStart: string, bEnd: string): number {
  const start = aStart > bStart ? aStart : bStart;
  const end = aEnd < bEnd ? aEnd : bEnd;
  if (end < start) return 0;
  return diffDaysInclusive(start, end);
}

/**
 * 칸반 보드 상태별 컬럼(DRAFT, BACKLOG, IN_PROGRESS, IN_REVIEW, DONE)으로 태스크를 그룹핑한다.
 */
export function buildKanbanColumns(tasks: TaskDTO[]): Record<TaskStatus, TaskDTO[]> {
  const columns: Record<TaskStatus, TaskDTO[]> = {
    DRAFT: [],
    BACKLOG: [],
    IN_PROGRESS: [],
    IN_REVIEW: [],
    DONE: [],
  };

  for (const t of tasks) {
    columns[t.status].push(t);
  }

  for (const status of Object.keys(columns) as TaskStatus[]) {
    columns[status].sort((a, b) => {
      const pDiff = PRIORITY_DESC[b.priority] - PRIORITY_DESC[a.priority];
      if (pDiff !== 0) return pDiff;
      return a.dueDate.localeCompare(b.dueDate);
    });
  }

  return columns;
}

export interface TimelineWeekMarker {
  key: string;
  label: string;
  startDate: string;
  endDate: string;
  leftPercent: number;
  widthPercent: number;
}

export interface TimelineBar {
  taskId: string;
  title: string;
  epicId: string | null;
  assigneeId: string | null;
  status: TaskStatus;
  priority: Priority;
  startDate: string;
  dueDate: string;
  leftPercent: number;
  widthPercent: number;
  isOverdue: boolean;
  hasConflict: boolean;
}

export interface TimelineEdge {
  fromTaskId: string;
  toTaskId: string;
  hasConflict: boolean;
}

export interface TimelineData {
  startDate: string;
  endDate: string;
  targetEndDate: string;
  targetEndPercent: number;
  totalDays: number;
  weeks: TimelineWeekMarker[];
  bars: TimelineBar[];
  edges: TimelineEdge[];
}

/**
 * 의존성 타임라인/간트 뷰를 위한 주차 축, 태스크 바 위치(%), 의존성 엣지, 충돌 여부를 계산한다.
 */
export function buildTimelineData(tasks: TaskDTO[], startDate: string, targetEndDate: string): TimelineData {
  let minStart = startDate;
  let maxEnd = targetEndDate;
  for (const t of tasks) {
    if (t.startDate && t.startDate < minStart) minStart = t.startDate;
    if (t.dueDate && t.dueDate > maxEnd) maxEnd = t.dueDate;
  }

  const totalDays = Math.max(1, diffDaysInclusive(minStart, maxEnd));
  const minMs = parseUtcDate(minStart).getTime();

  const weeks: TimelineWeekMarker[] = [];
  const totalWeeks = Math.max(1, Math.ceil(totalDays / 7));
  for (let i = 0; i < totalWeeks; i++) {
    const wStart = addCalendarDays(parseUtcDate(minStart), i * 7);
    const wEndCandidate = addCalendarDays(wStart, 6);
    const wStartIso = formatUtcDate(wStart);
    const wEndIso = formatUtcDate(wEndCandidate) > maxEnd ? maxEnd : formatUtcDate(wEndCandidate);
    const offsetDays = Math.round((wStart.getTime() - minMs) / 86400000);
    const spanDays = Math.max(1, diffDaysInclusive(wStartIso, wEndIso));
    weeks.push({
      key: `w_${i + 1}`,
      label: `${i + 1}주차 (${wStartIso.slice(5)})`,
      startDate: wStartIso,
      endDate: wEndIso,
      leftPercent: Number(((offsetDays / totalDays) * 100).toFixed(2)),
      widthPercent: Number(((spanDays / totalDays) * 100).toFixed(2)),
    });
  }

  const taskById = new Map(tasks.map((t) => [t.id, t]));
  const edges: TimelineEdge[] = [];

  const bars: TimelineBar[] = tasks.map((t) => {
    const startOffset = Math.max(0, Math.round((parseUtcDate(t.startDate).getTime() - minMs) / 86400000));
    const spanDays = Math.max(1, diffDaysInclusive(t.startDate, t.dueDate));
    let hasConflict = false;

    for (const pid of t.predecessorIds) {
      const pred = taskById.get(pid);
      if (pred) {
        const edgeConflict = pred.dueDate > t.startDate;
        if (edgeConflict) hasConflict = true;
        edges.push({
          fromTaskId: pid,
          toTaskId: t.id,
          hasConflict: edgeConflict,
        });
      }
    }

    return {
      taskId: t.id,
      title: t.title,
      epicId: t.epicId,
      assigneeId: t.assigneeId,
      status: t.status,
      priority: t.priority,
      startDate: t.startDate,
      dueDate: t.dueDate,
      leftPercent: Number(((startOffset / totalDays) * 100).toFixed(2)),
      widthPercent: Number(Math.max(2, (spanDays / totalDays) * 100).toFixed(2)),
      isOverdue: t.status !== "DONE" && t.dueDate > targetEndDate,
      hasConflict,
    };
  });

  const targetOffset = Math.max(1, diffDaysInclusive(minStart, targetEndDate));
  const targetEndPercent = Number(Math.min(100, (targetOffset / totalDays) * 100).toFixed(2));

  return {
    startDate: minStart,
    endDate: maxEnd,
    targetEndDate,
    targetEndPercent,
    totalDays,
    weeks,
    bars,
    edges,
  };
}

export interface WorkloadWeek {
  weekIndex: number;
  key: string;
  label: string;
  startDate: string;
  endDate: string;
}

export type WorkloadLevel = "IDLE" | "OPTIMAL" | "WARNING" | "OVERLOAD";

export interface WorkloadCell {
  memberId: string;
  weekKey: string;
  weekIndex: number;
  projectHours: number;
  otherProjectHours: number;
  allocatedHours: number;
  capacityHours: number;
  utilization: number; // %
  level: WorkloadLevel;
  levelLabel: string;
  taskIds: string[];
}

export interface WorkloadHeatmapData {
  weeks: WorkloadWeek[];
  cells: WorkloadCell[];
}

function classifyUtilization(utilizationPct: number): { level: WorkloadLevel; levelLabel: string } {
  if (utilizationPct > 100) return { level: "OVERLOAD", levelLabel: "과부하" };
  if (utilizationPct > 85) return { level: "WARNING", levelLabel: "주의" };
  if (utilizationPct >= 60) return { level: "OPTIMAL", levelLabel: "적정" };
  return { level: "IDLE", levelLabel: "여유" };
}

/**
 * 팀원 × 주차별 워크로드 히트맵을 계산한다. (현재 프로젝트 + 타 활성 프로젝트 공수를 일별 안분 합산)
 */
export function buildWorkloadHeatmap(
  tasks: TaskDTO[],
  otherActiveTasks: TaskDTO[],
  members: MemberDTO[],
  startDate: string,
  targetEndDate: string,
): WorkloadHeatmapData {
  let maxEnd = targetEndDate;
  for (const t of tasks) {
    if (t.dueDate && t.dueDate > maxEnd) maxEnd = t.dueDate;
  }

  const totalDays = Math.max(7, diffDaysInclusive(startDate, maxEnd));
  const weekCount = Math.max(1, Math.ceil(totalDays / 7));

  const weeks: WorkloadWeek[] = [];
  for (let i = 0; i < weekCount; i++) {
    const wStart = addCalendarDays(parseUtcDate(startDate), i * 7);
    const wEnd = addCalendarDays(wStart, 6);
    const wStartIso = formatUtcDate(wStart);
    const wEndIso = formatUtcDate(wEnd);
    weeks.push({
      weekIndex: i,
      key: `w_${i + 1}`,
      label: `${i + 1}주차 (${wStartIso.slice(5)})`,
      startDate: wStartIso,
      endDate: wEndIso,
    });
  }

  const cells: WorkloadCell[] = [];
  const activeProjectTasks = tasks.filter((t) => t.status !== "DONE" && t.assigneeId);
  const activeOtherTasks = otherActiveTasks.filter((t) => t.status !== "DONE" && t.assigneeId);

  for (const m of members) {
    const memberProjectTasks = activeProjectTasks.filter((t) => t.assigneeId === m.id);
    const memberOtherTasks = activeOtherTasks.filter((t) => t.assigneeId === m.id);

    for (const w of weeks) {
      let projectHours = 0;
      let otherProjectHours = 0;
      const taskIds: string[] = [];

      for (const t of memberProjectTasks) {
        const overlap = overlapDaysInclusive(t.startDate, t.dueDate, w.startDate, w.endDate);
        if (overlap > 0) {
          const span = Math.max(1, diffDaysInclusive(t.startDate, t.dueDate));
          projectHours += t.estimatedHours * (overlap / span);
          taskIds.push(t.id);
        }
      }

      for (const t of memberOtherTasks) {
        const overlap = overlapDaysInclusive(t.startDate, t.dueDate, w.startDate, w.endDate);
        if (overlap > 0) {
          const span = Math.max(1, diffDaysInclusive(t.startDate, t.dueDate));
          otherProjectHours += t.estimatedHours * (overlap / span);
        }
      }

      const projRounded = Math.round(projectHours * 10) / 10;
      const otherRounded = Math.round(otherProjectHours * 10) / 10;
      const allocatedHours = Math.round((projectHours + otherProjectHours) * 10) / 10;
      const capacityHours = Math.max(1, m.weeklyCapacityHours);
      const utilization = Math.round((allocatedHours / capacityHours) * 100);
      const { level, levelLabel } = classifyUtilization(utilization);

      cells.push({
        memberId: m.id,
        weekKey: w.key,
        weekIndex: w.weekIndex,
        projectHours: projRounded,
        otherProjectHours: otherRounded,
        allocatedHours,
        capacityHours,
        utilization,
        level,
        levelLabel,
        taskIds,
      });
    }
  }

  return { weeks, cells };
}
