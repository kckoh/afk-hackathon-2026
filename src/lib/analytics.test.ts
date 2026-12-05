import { describe, expect, it } from "vitest";
import { buildKanbanColumns, buildTimelineData, buildWorkloadHeatmap } from "./analytics";
import type { MemberDTO, TaskDTO } from "./types";

const members: MemberDTO[] = [
  {
    id: "m_fe1",
    name: "박프론트",
    email: "fe1@planflow.kr",
    role: "FRONTEND",
    appRole: "MEMBER",
    skills: ["React", "TypeScript"],
    weeklyCapacityHours: 32,
    avatarColor: "#10b981",
  },
];

function makeTask(overrides: Partial<TaskDTO> & { id: string; title: string }): TaskDTO {
  return {
    projectId: "proj_1",
    epicId: "ep_1",
    description: "",
    requiredRole: "FRONTEND",
    requiredSkills: ["React"],
    estimatedHours: 8,
    priority: "MEDIUM",
    status: "BACKLOG",
    assigneeId: "m_fe1",
    matchScore: 90,
    assignmentReason: "",
    locked: false,
    startDate: "2026-12-07",
    dueDate: "2026-12-08",
    isDraft: false,
    predecessorIds: [],
    ...overrides,
  };
}

describe("buildKanbanColumns", () => {
  it("상태별로 태스크를 분류하고 우선순위·마감일 순으로 정렬한다", () => {
    const tasks = [
      makeTask({ id: "t_1", title: "낮은 우선순위", status: "BACKLOG", priority: "LOW", dueDate: "2026-12-08" }),
      makeTask({ id: "t_2", title: "긴급 작업", status: "BACKLOG", priority: "URGENT", dueDate: "2026-12-10" }),
      makeTask({ id: "t_3", title: "진행 중", status: "IN_PROGRESS", priority: "HIGH" }),
      makeTask({ id: "t_4", title: "완료", status: "DONE", priority: "MEDIUM" }),
    ];

    const cols = buildKanbanColumns(tasks);
    expect(cols.BACKLOG.map((t) => t.id)).toEqual(["t_2", "t_1"]);
    expect(cols.IN_PROGRESS).toHaveLength(1);
    expect(cols.DONE).toHaveLength(1);
    expect(cols.IN_REVIEW).toHaveLength(0);
  });
});

describe("buildTimelineData", () => {
  it("간트 바 좌표, 의존성 엣지, 마감 초과 및 충돌 여부를 계산한다", () => {
    const tasks = [
      makeTask({ id: "t_1", title: "선행", startDate: "2026-12-07", dueDate: "2026-12-10" }),
      makeTask({
        id: "t_2",
        title: "후속 충돌+지연",
        startDate: "2026-12-09",
        dueDate: "2026-12-16",
        predecessorIds: ["t_1"],
      }),
    ];

    const timeline = buildTimelineData(tasks, "2026-12-07", "2026-12-14");
    expect(timeline.weeks.length).toBeGreaterThanOrEqual(2);
    expect(timeline.edges).toEqual([{ fromTaskId: "t_1", toTaskId: "t_2", hasConflict: true }]);

    const bar1 = timeline.bars.find((b) => b.taskId === "t_1")!;
    const bar2 = timeline.bars.find((b) => b.taskId === "t_2")!;
    expect(bar1.leftPercent).toBe(0);
    expect(bar1.widthPercent).toBeGreaterThan(0);
    expect(bar2.hasConflict).toBe(true);
    expect(bar2.isOverdue).toBe(true);
  });
});

describe("buildWorkloadHeatmap", () => {
  it("주차별 공수 안분과 타 프로젝트 활성 공수를 합산해 부하율과 등급을 산출한다", () => {
    const tasks = [
      // 1주차(12-07 ~ 12-13) 내 24시간
      makeTask({ id: "t_curr", title: "현재 프로젝트", estimatedHours: 24, startDate: "2026-12-07", dueDate: "2026-12-10" }),
    ];
    const otherActiveTasks = [
      // 1주차에 걸친 타 프로젝트 16시간 -> 합계 40시간 / 32시간 = 125% (OVERLOAD)
      makeTask({
        id: "t_other",
        projectId: "proj_other",
        title: "타 프로젝트",
        estimatedHours: 16,
        startDate: "2026-12-07",
        dueDate: "2026-12-11",
      }),
    ];

    const heatmap = buildWorkloadHeatmap(tasks, otherActiveTasks, members, "2026-12-07", "2026-12-20");
    expect(heatmap.weeks).toHaveLength(2);

    const week1Cell = heatmap.cells.find((c) => c.memberId === "m_fe1" && c.weekIndex === 0)!;
    const week2Cell = heatmap.cells.find((c) => c.memberId === "m_fe1" && c.weekIndex === 1)!;

    expect(week1Cell.projectHours).toBe(24);
    expect(week1Cell.otherProjectHours).toBe(16);
    expect(week1Cell.allocatedHours).toBe(40);
    expect(week1Cell.utilization).toBe(125);
    expect(week1Cell.level).toBe("OVERLOAD");
    expect(week1Cell.levelLabel).toBe("과부하");
    expect(week1Cell.taskIds).toEqual(["t_curr"]);

    expect(week2Cell.allocatedHours).toBe(0);
    expect(week2Cell.level).toBe("IDLE");
  });
});
