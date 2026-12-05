import { describe, expect, it } from "vitest";
import { applyRebalanceProposals, buildRebalancePreview, detectProjectWarnings } from "./rebalancer";
import type { MemberDTO, TaskDTO } from "./types";

const members: MemberDTO[] = [
  {
    id: "m_be1",
    name: "김백엔드",
    email: "be1@planflow.kr",
    role: "BACKEND",
    appRole: "MEMBER",
    skills: ["TypeScript", "SQL"],
    weeklyCapacityHours: 30,
    avatarColor: "#3b82f6",
  },
  {
    id: "m_fs1",
    name: "최풀스택",
    email: "fs1@planflow.kr",
    role: "FULLSTACK",
    appRole: "MEMBER",
    skills: ["TypeScript", "React", "SQL"],
    weeklyCapacityHours: 30,
    avatarColor: "#8b5cf6",
  },
];

function makeTask(overrides: Partial<TaskDTO> & { id: string; title: string }): TaskDTO {
  return {
    projectId: "proj_1",
    epicId: "ep_1",
    description: "",
    requiredRole: "BACKEND",
    requiredSkills: ["TypeScript"],
    estimatedHours: 10,
    priority: "MEDIUM",
    status: "DRAFT",
    assigneeId: "m_be1",
    matchScore: 80,
    assignmentReason: "초기 배정",
    locked: false,
    startDate: "2026-12-07",
    dueDate: "2026-12-08",
    isDraft: true,
    predecessorIds: [],
    ...overrides,
  };
}

describe("detectProjectWarnings", () => {
  it("과부하, 의존성 충돌, 마감일 초과, 미배정 경고를 모두 탐지한다", () => {
    const tasks: TaskDTO[] = [
      makeTask({ id: "t_1", title: "선행 API", estimatedHours: 42, startDate: "2026-12-07", dueDate: "2026-12-10" }),
      makeTask({
        id: "t_2",
        title: "후속 API",
        estimatedHours: 24,
        startDate: "2026-12-09", // 선행 마감일(12-10)보다 빠름 -> DEPENDENCY_CONFLICT
        dueDate: "2026-12-15",   // 목표 마감일(12-11) 초과 -> DEADLINE_EXCEEDED
        predecessorIds: ["t_1"],
      }),
      makeTask({ id: "t_3", title: "미배정 작업", assigneeId: null, startDate: "2026-12-07", dueDate: "2026-12-08" }),
    ];

    const warnings = detectProjectWarnings(tasks, members, {}, "2026-12-11");
    const levels = warnings.map((w) => w.level);

    expect(levels).toContain("OVERLOAD");
    expect(levels).toContain("DEPENDENCY_CONFLICT");
    expect(levels).toContain("DEADLINE_EXCEEDED");
    expect(warnings.some((w) => w.taskId === "t_3" && w.level === "WARNING")).toBe(true);
  });
});

describe("buildRebalancePreview & applyRebalanceProposals", () => {
  it("여유 인원이 있으면 REASSIGN 제안을 생성해 피크 부하율을 낮춘다", () => {
    const tasks: TaskDTO[] = [
      makeTask({ id: "t_high", title: "핵심 인증", priority: "HIGH", estimatedHours: 24, assigneeId: "m_be1" }),
      makeTask({ id: "t_low", title: "로그 정리", priority: "LOW", estimatedHours: 12, assigneeId: "m_be1" }),
    ];

    const preview = buildRebalancePreview(tasks, members, {}, "2026-12-11");

    expect(preview.beforePeakUtilization).toBe(120);
    expect(preview.proposals.length).toBeGreaterThanOrEqual(1);
    expect(preview.proposals[0].type).toBe("REASSIGN");
    expect(preview.proposals[0].taskId).toBe("t_low");
    expect(preview.proposals[0].toAssigneeId).toBe("m_fs1");
    expect(preview.afterPeakUtilization).toBeLessThan(preview.beforePeakUtilization);

    const applied = applyRebalanceProposals(
      tasks,
      preview.proposals,
      [preview.proposals[0].id],
      members,
      "2026-12-07",
    );
    expect(applied.find((t) => t.id === "t_low")?.assigneeId).toBe("m_fs1");
    expect(applied.find((t) => t.id === "t_high")?.assigneeId).toBe("m_be1");
  });

  it("대체 인원이 없으면 RESCHEDULE 제안을 생성하고 적용 시 후속 태스크 일정을 연쇄 보정한다", () => {
    const solo = [members[0]];
    const tasks: TaskDTO[] = [
      makeTask({
        id: "t_1",
        title: "핵심 API",
        priority: "HIGH",
        estimatedHours: 24,
        startDate: "2026-12-07",
        dueDate: "2026-12-10",
      }),
      makeTask({
        id: "t_2",
        title: "보조 배치",
        priority: "LOW",
        estimatedHours: 12,
        startDate: "2026-12-07",
        dueDate: "2026-12-08",
      }),
      makeTask({
        id: "t_3",
        title: "배치 검증",
        priority: "MEDIUM",
        estimatedHours: 6,
        startDate: "2026-12-09",
        dueDate: "2026-12-09",
        predecessorIds: ["t_2"],
      }),
    ];

    const preview = buildRebalancePreview(tasks, solo, {}, "2026-12-11");
    const resched = preview.proposals.find((p) => p.type === "RESCHEDULE" && p.taskId === "t_2");
    expect(resched).toBeDefined();

    const applied = applyRebalanceProposals(tasks, preview.proposals, [resched!.id], solo, "2026-12-07");
    const t2After = applied.find((t) => t.id === "t_2")!;
    const t3After = applied.find((t) => t.id === "t_3")!;

    expect(t2After.startDate).toBe(resched!.toStartDate);
    // 후속 t_3는 연쇄 보정되어 t_2 마감일 이후에 시작해야 함
    expect(t3After.startDate > t2After.dueDate).toBe(true);
  });
});
