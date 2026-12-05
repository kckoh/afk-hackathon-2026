import { describe, expect, it } from "vitest";
import { assignAndScheduleTasks } from "./assigner";
import type { MemberDTO, PlannedTask } from "./types";

const members: MemberDTO[] = [
  {
    id: "m_be1",
    name: "김백엔드",
    email: "be1@planflow.kr",
    role: "BACKEND",
    appRole: "MEMBER",
    skills: ["TypeScript", "SQL", "API"],
    weeklyCapacityHours: 32,
    avatarColor: "#3b82f6",
  },
  {
    id: "m_be2",
    name: "이백엔드",
    email: "be2@planflow.kr",
    role: "BACKEND",
    appRole: "MEMBER",
    skills: ["TypeScript", "SQL", "API"],
    weeklyCapacityHours: 32,
    avatarColor: "#6366f1",
  },
  {
    id: "m_fe1",
    name: "박프론트",
    email: "fe1@planflow.kr",
    role: "FRONTEND",
    appRole: "MEMBER",
    skills: ["React", "TypeScript", "Tailwind"],
    weeklyCapacityHours: 32,
    avatarColor: "#10b981",
  },
];

describe("assignAndScheduleTasks", () => {
  it("직무와 기술 스택이 일치하는 담당자를 배정하고 한국어 추천 사유를 생성한다", () => {
    const tasks: PlannedTask[] = [
      {
        tempId: "t_1",
        epicTempId: "ep_1",
        title: "REST API 구축",
        description: "API",
        requiredRole: "BACKEND",
        requiredSkills: ["TypeScript", "SQL"],
        estimatedHours: 6,
        priority: "HIGH",
        dependsOnTempIds: [],
      },
      {
        tempId: "t_2",
        epicTempId: "ep_1",
        title: "대시보드 UI 구현",
        description: "UI",
        requiredRole: "FRONTEND",
        requiredSkills: ["React", "Tailwind"],
        estimatedHours: 12,
        priority: "HIGH",
        dependsOnTempIds: ["t_1"],
      },
    ];

    const res = assignAndScheduleTasks({
      tasks,
      members,
      existingActiveHours: {},
      startDate: "2026-12-07", // 월요일
      targetEndDate: "2026-12-18",
      planningMode: "balanced",
    });

    const t1 = res.tasks.find((t) => t.tempId === "t_1")!;
    const t2 = res.tasks.find((t) => t.tempId === "t_2")!;

    expect(["m_be1", "m_be2"]).toContain(t1.assigneeId);
    expect(t2.assigneeId).toBe("m_fe1");
    expect(t1.matchScore).toBeGreaterThanOrEqual(80);
    expect(t1.assignmentReason).toContain("백엔드 직무 일치");
    expect(t2.assignmentReason).toContain("프론트엔드 직무 일치");

    // t_1은 6시간(1일): 12-07 ~ 12-07, t_2는 후속 12시간(2일): 12-08 ~ 12-09
    expect(t1.startDate).toBe("2026-12-07");
    expect(t1.dueDate).toBe("2026-12-07");
    expect(t2.startDate).toBe("2026-12-08");
    expect(t2.dueDate).toBe("2026-12-09");
  });

  it("balanced 모드에서 기존 부하가 높은 팀원 대신 여유가 있는 팀원에게 배정한다", () => {
    const tasks: PlannedTask[] = [
      {
        tempId: "t_be",
        epicTempId: "ep_1",
        title: "인증 서버 구현",
        description: "Auth",
        requiredRole: "BACKEND",
        requiredSkills: ["TypeScript", "SQL"],
        estimatedHours: 10,
        priority: "HIGH",
        dependsOnTempIds: [],
      },
    ];

    const res = assignAndScheduleTasks({
      tasks,
      members,
      existingActiveHours: { m_be1: 30, m_be2: 0 },
      startDate: "2026-12-07",
      targetEndDate: "2026-12-13", // 1주: cap 32h
      planningMode: "balanced",
    });

    expect(res.tasks[0].assigneeId).toBe("m_be2");
  });

  it("주말을 건너뛰어 근무일 기준으로 일정을 배치한다", () => {
    const tasks: PlannedTask[] = [
      {
        tempId: "t_fri",
        epicTempId: "ep_1",
        title: "금요일 시작 작업",
        description: "",
        requiredRole: "FRONTEND",
        requiredSkills: ["React"],
        estimatedHours: 12, // 2근무일 -> 금(12-11), 월(12-14)
        priority: "MEDIUM",
        dependsOnTempIds: [],
      },
    ];

    const res = assignAndScheduleTasks({
      tasks,
      members,
      existingActiveHours: {},
      startDate: "2026-12-11", // 금요일
      targetEndDate: "2026-12-18",
      planningMode: "speed",
    });

    expect(res.tasks[0].startDate).toBe("2026-12-11");
    expect(res.tasks[0].dueDate).toBe("2026-12-14");
  });

  it("과부하 및 목표 마감일 초과 시 경고를 생성한다", () => {
    const singleMember = [members[0]];
    const tasks: PlannedTask[] = [
      {
        tempId: "t_big",
        epicTempId: "ep_1",
        title: "대규모 마이그레이션",
        description: "",
        requiredRole: "BACKEND",
        requiredSkills: ["SQL"],
        estimatedHours: 40, // 1주 cap 32h 초과 + 7근무일 소요
        priority: "URGENT",
        dependsOnTempIds: [],
      },
    ];

    const res = assignAndScheduleTasks({
      tasks,
      members: singleMember,
      existingActiveHours: {},
      startDate: "2026-12-07",
      targetEndDate: "2026-12-11",
      planningMode: "balanced",
    });

    const levels = res.warnings.map((w) => w.level);
    expect(levels).toContain("OVERLOAD");
    expect(levels).toContain("DEADLINE_EXCEEDED");
  });
});
