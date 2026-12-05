import type { PrismaClient } from "@prisma/client";
import { addDays } from "./mappers";

/**
 * 데모 시드 데이터.
 * - IT 팀원 7명 (7개 직무 각 1명, LEAD 1명)
 * - 진행 중(ACTIVE) 샘플 프로젝트 1개: "커머스 정산 대시보드 개편"
 *   → 새 기획을 분석할 때 "타 프로젝트 기존 워크로드"로 잡혀 배정/히트맵 시연에 쓰인다.
 *
 * 날짜는 실행 시점 기준으로 계산해서(지난주 월요일 시작) 언제 시연해도 "진행 중"으로 보이게 한다.
 */

export const DEMO_MEMBERS = [
  {
    id: "m_pm",
    name: "김리드",
    email: "lead@planflow.dev",
    role: "PM",
    appRole: "LEAD",
    skills: ["기획", "Jira", "데이터 분석", "문서화"],
    weeklyCapacityHours: 32,
    avatarColor: "#6366F1",
  },
  {
    id: "m_design",
    name: "이디자인",
    email: "design@planflow.dev",
    role: "DESIGN",
    appRole: "MEMBER",
    skills: ["Figma", "UX 리서치", "디자인 시스템", "프로토타이핑"],
    weeklyCapacityHours: 32,
    avatarColor: "#EC4899",
  },
  {
    id: "m_fe1",
    name: "박프론트",
    email: "frontend@planflow.dev",
    role: "FRONTEND",
    appRole: "MEMBER",
    skills: ["React", "TypeScript", "Next.js", "Tailwind"],
    weeklyCapacityHours: 36,
    avatarColor: "#3B82F6",
  },
  {
    id: "m_be1",
    name: "최백엔드",
    email: "backend@planflow.dev",
    role: "BACKEND",
    appRole: "MEMBER",
    skills: ["Node.js", "TypeScript", "SQL", "API", "Prisma"],
    weeklyCapacityHours: 36,
    avatarColor: "#10B981",
  },
  {
    id: "m_fs",
    name: "정풀스택",
    email: "fullstack@planflow.dev",
    role: "FULLSTACK",
    appRole: "MEMBER",
    skills: ["React", "Node.js", "TypeScript", "SQL", "Next.js"],
    weeklyCapacityHours: 32,
    avatarColor: "#F59E0B",
  },
  {
    id: "m_qa",
    name: "한큐에이",
    email: "qa@planflow.dev",
    role: "QA",
    appRole: "MEMBER",
    skills: ["QA", "테스트 자동화", "Playwright", "Vitest"],
    weeklyCapacityHours: 32,
    avatarColor: "#8B5CF6",
  },
  {
    id: "m_devops",
    name: "윤데브옵스",
    email: "devops@planflow.dev",
    role: "DEVOPS",
    appRole: "MEMBER",
    skills: ["Docker", "CI/CD", "AWS", "모니터링"],
    weeklyCapacityHours: 24,
    avatarColor: "#64748B",
  },
] as const;

export const DEMO_PROJECT_ID = "proj_demo_settlement";

const DEMO_PRD = `# 커머스 정산 대시보드 개편

## 1. 정산 데이터 파이프라인
- 일 단위 정산 집계 배치와 조회 API
- 정산 집계 DB 스키마 재설계

## 2. 정산 대시보드 UI
- 판매자별 정산 현황 차트 대시보드
- 정산 상세 내역 필터 및 엑셀 다운로드

## 3. 검증 및 배포
- 정산 금액 정합성 테스트
- 무중단 배포 파이프라인과 모니터링
`;

interface DemoTask {
  id: string;
  epicId: string;
  title: string;
  description: string;
  requiredRole: string;
  requiredSkills: string[];
  estimatedHours: number;
  priority: string;
  status: string;
  assigneeId: string;
  matchScore: number;
  assignmentReason: string;
  startOffset: number; // 프로젝트 시작일 기준 일수
  endOffset: number;
  predecessorIds: string[];
}

const DEMO_TASKS: DemoTask[] = [
  {
    id: "t_demo_1",
    epicId: "ep_demo_1",
    title: "정산 대시보드 요구사항 정리",
    description: "판매자·재무팀 인터뷰 결과를 바탕으로 정산 지표와 화면 범위를 확정한다.",
    requiredRole: "PM",
    requiredSkills: ["기획", "데이터 분석"],
    estimatedHours: 8,
    priority: "HIGH",
    status: "DONE",
    assigneeId: "m_pm",
    matchScore: 100,
    assignmentReason: "PM 직무 일치 · 필요 스킬(기획, 데이터 분석) 100% 보유",
    startOffset: 0,
    endOffset: 1,
    predecessorIds: [],
  },
  {
    id: "t_demo_2",
    epicId: "ep_demo_2",
    title: "정산 화면 와이어프레임·시안",
    description: "정산 현황/상세 화면 와이어프레임과 디자인 시안을 Figma로 제작한다.",
    requiredRole: "DESIGN",
    requiredSkills: ["Figma", "디자인 시스템"],
    estimatedHours: 12,
    priority: "HIGH",
    status: "DONE",
    assigneeId: "m_design",
    matchScore: 100,
    assignmentReason: "디자인 직무 일치 · 필요 스킬(Figma, 디자인 시스템) 100% 보유",
    startOffset: 2,
    endOffset: 3,
    predecessorIds: ["t_demo_1"],
  },
  {
    id: "t_demo_3",
    epicId: "ep_demo_1",
    title: "정산 집계 DB 스키마 설계",
    description: "판매자·주문·정산 테이블 관계를 재설계하고 인덱스를 정의한다.",
    requiredRole: "BACKEND",
    requiredSkills: ["SQL", "Prisma"],
    estimatedHours: 10,
    priority: "URGENT",
    status: "DONE",
    assigneeId: "m_be1",
    matchScore: 98,
    assignmentReason: "백엔드 직무 일치 · 필요 스킬(SQL, Prisma) 100% 보유",
    startOffset: 2,
    endOffset: 3,
    predecessorIds: ["t_demo_1"],
  },
  {
    id: "t_demo_4",
    epicId: "ep_demo_1",
    title: "정산 집계 배치 및 조회 API 구현",
    description: "일 단위 정산 집계 배치와 판매자별 정산 조회 REST API를 구현한다.",
    requiredRole: "BACKEND",
    requiredSkills: ["Node.js", "API", "SQL"],
    estimatedHours: 16,
    priority: "HIGH",
    status: "IN_PROGRESS",
    assigneeId: "m_be1",
    matchScore: 92,
    assignmentReason: "백엔드 직무 일치 · 필요 스킬(Node.js, API, SQL) 100% 보유 · 배정 후 주간 부하율 72%",
    startOffset: 4,
    endOffset: 6,
    predecessorIds: ["t_demo_3"],
  },
  {
    id: "t_demo_5",
    epicId: "ep_demo_2",
    title: "정산 현황 차트 컴포넌트 개발",
    description: "판매자별 정산 추이 차트와 요약 카드 컴포넌트를 구현한다.",
    requiredRole: "FRONTEND",
    requiredSkills: ["React", "TypeScript"],
    estimatedHours: 14,
    priority: "HIGH",
    status: "IN_PROGRESS",
    assigneeId: "m_fe1",
    matchScore: 95,
    assignmentReason: "프론트엔드 직무 일치 · 필요 스킬(React, TypeScript) 100% 보유",
    startOffset: 4,
    endOffset: 6,
    predecessorIds: ["t_demo_2"],
  },
  {
    id: "t_demo_6",
    epicId: "ep_demo_2",
    title: "대시보드-정산 API 연동 및 엑셀 다운로드",
    description: "차트/상세 화면을 정산 조회 API와 연동하고 엑셀 다운로드를 붙인다.",
    requiredRole: "FULLSTACK",
    requiredSkills: ["React", "Node.js"],
    estimatedHours: 12,
    priority: "MEDIUM",
    status: "BACKLOG",
    assigneeId: "m_fs",
    matchScore: 90,
    assignmentReason: "풀스택 직무 일치 · 필요 스킬(React, Node.js) 100% 보유",
    startOffset: 7,
    endOffset: 8,
    predecessorIds: ["t_demo_4", "t_demo_5"],
  },
  {
    id: "t_demo_7",
    epicId: "ep_demo_3",
    title: "정산 금액 정합성 테스트",
    description: "샘플 주문 데이터로 정산 금액과 대시보드 합계가 일치하는지 검증한다.",
    requiredRole: "QA",
    requiredSkills: ["QA", "테스트 자동화"],
    estimatedHours: 10,
    priority: "HIGH",
    status: "BACKLOG",
    assigneeId: "m_qa",
    matchScore: 96,
    assignmentReason: "QA 직무 일치 · 필요 스킬(QA, 테스트 자동화) 100% 보유",
    startOffset: 9,
    endOffset: 10,
    predecessorIds: ["t_demo_6"],
  },
  {
    id: "t_demo_8",
    epicId: "ep_demo_3",
    title: "무중단 배포 파이프라인 구성",
    description: "정산 배치/API 배포를 위한 CI/CD 파이프라인과 롤백 절차를 구성한다.",
    requiredRole: "DEVOPS",
    requiredSkills: ["CI/CD", "Docker"],
    estimatedHours: 8,
    priority: "MEDIUM",
    status: "IN_REVIEW",
    assigneeId: "m_devops",
    matchScore: 94,
    assignmentReason: "DevOps 직무 일치 · 필요 스킬(CI/CD, Docker) 100% 보유",
    startOffset: 4,
    endOffset: 5,
    predecessorIds: ["t_demo_3"],
  },
  {
    id: "t_demo_9",
    epicId: "ep_demo_3",
    title: "운영 배포 및 모니터링 대시보드 설정",
    description: "운영 환경에 배포하고 정산 배치 실패 알림·모니터링을 설정한다.",
    requiredRole: "DEVOPS",
    requiredSkills: ["AWS", "모니터링"],
    estimatedHours: 6,
    priority: "MEDIUM",
    status: "BACKLOG",
    assigneeId: "m_devops",
    matchScore: 93,
    assignmentReason: "DevOps 직무 일치 · 필요 스킬(AWS, 모니터링) 100% 보유",
    startOffset: 11,
    endOffset: 11,
    predecessorIds: ["t_demo_7", "t_demo_8"],
  },
];

/** 오늘(UTC) 기준 지난주 월요일 00:00Z */
function lastWeekMonday(now = new Date()): Date {
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const dow = today.getUTCDay(); // 0=일 ... 6=토
  const diffToMonday = (dow + 6) % 7;
  return addDays(today, -diffToMonday - 7);
}

/**
 * 모든 데이터를 지우고 데모 상태로 되돌린다.
 * `prisma/seed.ts`(CLI)와 `POST /api/demo/reset`(API)에서 함께 사용한다.
 */
export async function resetDemoData(prisma: PrismaClient): Promise<{ members: number; projects: number; tasks: number }> {
  const start = lastWeekMonday();

  await prisma.$transaction(async (tx) => {
    // FK 순서대로 삭제 (Cascade가 있지만 명시적으로 비운다)
    await tx.taskDependency.deleteMany();
    await tx.task.deleteMany();
    await tx.epic.deleteMany();
    await tx.milestone.deleteMany();
    await tx.project.deleteMany();
    await tx.member.deleteMany();

    for (const m of DEMO_MEMBERS) {
      await tx.member.create({
        data: {
          id: m.id,
          name: m.name,
          email: m.email,
          role: m.role,
          appRole: m.appRole,
          skillsJson: JSON.stringify(m.skills),
          weeklyCapacityHours: m.weeklyCapacityHours,
          avatarColor: m.avatarColor,
        },
      });
    }

    await tx.project.create({
      data: {
        id: DEMO_PROJECT_ID,
        title: "커머스 정산 대시보드 개편",
        prdText: DEMO_PRD,
        constraintsJson: JSON.stringify({
          memberIds: DEMO_MEMBERS.map((m) => m.id),
          planningMode: "balanced",
        }),
        startDate: start,
        targetEndDate: addDays(start, 13),
        status: "ACTIVE",
        generationMode: "FALLBACK",
      },
    });

    const milestones = [
      { id: "ms_demo_1", title: "M1 설계·기반", offset: 3 },
      { id: "ms_demo_2", title: "M2 핵심 구현", offset: 8 },
      { id: "ms_demo_3", title: "M3 검증·배포", offset: 11 },
    ];
    for (const [i, ms] of milestones.entries()) {
      await tx.milestone.create({
        data: {
          id: ms.id,
          projectId: DEMO_PROJECT_ID,
          title: ms.title,
          targetDate: addDays(start, ms.offset),
          orderIndex: i,
        },
      });
    }

    const epics = [
      { id: "ep_demo_1", milestoneId: "ms_demo_1", title: "정산 데이터 파이프라인", priority: "URGENT" },
      { id: "ep_demo_2", milestoneId: "ms_demo_2", title: "정산 대시보드 UI", priority: "HIGH" },
      { id: "ep_demo_3", milestoneId: "ms_demo_3", title: "검증 및 배포", priority: "MEDIUM" },
    ];
    for (const [i, ep] of epics.entries()) {
      await tx.epic.create({
        data: {
          id: ep.id,
          projectId: DEMO_PROJECT_ID,
          milestoneId: ep.milestoneId,
          title: ep.title,
          priority: ep.priority,
          orderIndex: i,
        },
      });
    }

    for (const t of DEMO_TASKS) {
      await tx.task.create({
        data: {
          id: t.id,
          projectId: DEMO_PROJECT_ID,
          epicId: t.epicId,
          title: t.title,
          description: t.description,
          requiredRole: t.requiredRole,
          requiredSkillsJson: JSON.stringify(t.requiredSkills),
          estimatedHours: t.estimatedHours,
          priority: t.priority,
          status: t.status,
          assigneeId: t.assigneeId,
          matchScore: t.matchScore,
          assignmentReason: t.assignmentReason,
          startDate: addDays(start, t.startOffset),
          dueDate: addDays(start, t.endOffset),
          isDraft: false,
        },
      });
    }

    for (const t of DEMO_TASKS) {
      for (const pid of t.predecessorIds) {
        await tx.taskDependency.create({
          data: { predecessorId: pid, successorId: t.id, type: "FINISH_TO_START" },
        });
      }
    }
  });

  return { members: DEMO_MEMBERS.length, projects: 1, tasks: DEMO_TASKS.length };
}
