import { afterEach, describe, expect, it, vi } from "vitest";
import { generatePlanFromPrd, removeDependencyCycles } from "./planner";

describe("removeDependencyCycles", () => {
  it("자기 참조, 존재하지 않는 ID, 순환 의존성을 제거하고 유효한 선행 관계는 유지한다", () => {
    const input = [
      { id: "a", predecessorIds: ["a", "missing", "c"] },
      { id: "b", predecessorIds: ["a"] },
      { id: "c", predecessorIds: ["b"] },
      { id: "d", predecessorIds: ["b"] },
    ];

    const result = removeDependencyCycles(input);
    const byId = new Map(result.map((t) => [t.id, t.predecessorIds]));

    // 자기 참조 및 존재하지 않는 ID 제거
    expect(byId.get("a")).not.toContain("a");
    expect(byId.get("a")).not.toContain("missing");
    // 유효한 비순환 엣지는 유지
    expect(byId.get("d")).toEqual(["b"]);

    // 결과 그래프에 사이클이 없어야 함 (위상 정렬 가능 검증)
    const inDegree = new Map<string, number>();
    const adj = new Map<string, string[]>();
    for (const t of result) {
      inDegree.set(t.id, t.predecessorIds.length);
      for (const p of t.predecessorIds) {
        adj.set(p, [...(adj.get(p) ?? []), t.id]);
      }
    }
    const queue = result.filter((t) => (inDegree.get(t.id) ?? 0) === 0).map((t) => t.id);
    let visited = 0;
    while (queue.length > 0) {
      const cur = queue.shift()!;
      visited += 1;
      for (const next of adj.get(cur) ?? []) {
        const deg = (inDegree.get(next) ?? 0) - 1;
        inDegree.set(next, deg);
        if (deg === 0) queue.push(next);
      }
    }
    expect(visited).toBe(result.length);
  });
});

describe("generatePlanFromPrd", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("API 키가 없으면 로컬 폴백 엔진으로 마일스톤·에픽·태스크를 생성한다", async () => {
    const prd = `
# 사내 AI 회의록 요약 서비스
## 1. 인증 및 권한
- Google OAuth 로그인 API 및 세션 저장
- 팀원 역할 설정 화면 UI 구현

## 2. 회의록 요약 대시보드
- 음성 파일 업로드 및 실시간 요약 API 연동
- 요약 결과 조회 대시보드 페이지 구현
`;
    const res = await generatePlanFromPrd({
      prdText: prd,
      startDate: "2026-12-07",
      targetEndDate: "2026-12-25",
      planningMode: "balanced",
      availableRoles: ["PM", "DESIGN", "FRONTEND", "BACKEND", "QA", "DEVOPS"],
    });

    expect(res.mode).toBe("FALLBACK");
    expect(res.plan.milestones).toHaveLength(3);
    expect(res.plan.epics.length).toBeGreaterThanOrEqual(3);
    expect(res.plan.tasks.length).toBeGreaterThanOrEqual(6);

    const taskIds = new Set(res.plan.tasks.map((t) => t.tempId));
    for (const t of res.plan.tasks) {
      expect(t.estimatedHours).toBeGreaterThanOrEqual(2);
      for (const dep of t.dependsOnTempIds) {
        expect(taskIds.has(dep)).toBe(true);
        expect(dep).not.toBe(t.tempId);
      }
    }
  });

  it("구조화되지 않은 평문 PRD에서도 기본 에픽과 태스크를 생성한다", async () => {
    const res = await generatePlanFromPrd({
      prdText: "간단한 팀 일정 공유 캘린더를 만들고 싶습니다. 알림 기능도 필요합니다.",
      startDate: "2026-12-07",
      targetEndDate: "2026-12-18",
      planningMode: "speed",
      availableRoles: ["FULLSTACK", "PM"],
    });

    expect(res.mode).toBe("FALLBACK");
    expect(res.plan.tasks.length).toBeGreaterThanOrEqual(3);
  });

  it("Gemini API 성공 시 GEMINI 모드를 반환하고 응답 내 순환 의존성을 제거한다", async () => {
    const mockPlan = {
      milestones: [{ tempId: "ms_1", title: "M1 설계·기반", targetOffsetDays: 4 }],
      epics: [{ tempId: "ep_1", milestoneTempId: "ms_1", title: "핵심 API", description: "백엔드", priority: "HIGH" }],
      tasks: [
        {
          tempId: "t_1",
          epicTempId: "ep_1",
          title: "DB 스키마 작성",
          description: "Prisma 모델 정의",
          requiredRole: "BACKEND",
          requiredSkills: ["SQL"],
          estimatedHours: 6,
          priority: "HIGH",
          dependsOnTempIds: ["t_2"],
        },
        {
          tempId: "t_2",
          epicTempId: "ep_1",
          title: "REST API 구현",
          description: "엔드포인트 작성",
          requiredRole: "BACKEND",
          requiredSkills: ["TypeScript"],
          estimatedHours: 10,
          priority: "HIGH",
          dependsOnTempIds: ["t_1"],
        },
      ],
    };

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: JSON.stringify(mockPlan) }] } }],
        }),
      }),
    );

    const res = await generatePlanFromPrd({
      prdText: "# 핵심 API\n- 스키마 및 API 구현",
      startDate: "2026-12-07",
      targetEndDate: "2026-12-14",
      planningMode: "balanced",
      availableRoles: ["BACKEND"],
      apiKey: "fake-key-for-test",
    });

    expect(res.mode).toBe("GEMINI");
    expect(res.plan.tasks).toHaveLength(2);
    // t_1 <-> t_2 사이클 중 하나는 반드시 제거되어야 함
    const t1 = res.plan.tasks.find((t) => t.tempId === "t_1")!;
    const t2 = res.plan.tasks.find((t) => t.tempId === "t_2")!;
    expect(t1.dependsOnTempIds.includes("t_2") && t2.dependsOnTempIds.includes("t_1")).toBe(false);
  });

  it("Gemini API가 오류를 반환하면 로컬 폴백으로 전환한다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
      }),
    );

    const res = await generatePlanFromPrd({
      prdText: "# 로그인\n- 이메일 로그인 구현",
      startDate: "2026-12-07",
      targetEndDate: "2026-12-14",
      planningMode: "balanced",
      availableRoles: ["BACKEND", "FRONTEND"],
      apiKey: "fake-key-for-test",
    });

    expect(res.mode).toBe("FALLBACK");
    expect(res.plan.tasks.length).toBeGreaterThan(0);
  });
});
