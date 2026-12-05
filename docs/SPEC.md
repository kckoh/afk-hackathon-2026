# SPEC.md — 프로젝트 설계 명세서 (PlanFlow)

> 상세 아키텍처, 알고리즘 수식, UI/UX 와이어프레임 전체 내용은 [detailed-design.md](./detailed-design.md)를 참고하세요.

## 1. 해결하려는 문제 & 핵심 아이디어
- **해결하려는 문제**: IT·프로덕트 개발팀이 기획(PRD)을 완료한 직후, PM/리드가 기획서를 해석해 WBS 태스크로 분해하고 팀원별 직무·기술 스택·현재 워크로드와 의존성을 따져 배정·일정 산정까지 수작업으로 처리하는 데 과도한 시간이 소요된다.
- **핵심 아이디어**: 기획서(PRD 텍스트/마크다운)를 입력하고 부족한 제약 조건을 보완 폼으로 채우면, AI가 **마일스톤 → 에픽 → 직무별 태스크(선후 의존성·예상 공수·일정 포함)**로 분해하고 **직무·기술 스택·잔여 가용 시간** 기반으로 최적 담당자를 추천한다. 과부하/충돌 발생 시 **원클릭 AI 리밸런싱(재배정 또는 일정 순연)** 대안을 제시하며, 리드가 검토·수정한 뒤 **일괄 확정(Publish)**하면 **칸반 보드·의존성 타임라인·워크로드 히트맵**에서 실행을 추적할 수 있는 한국어 기반 독립형 웹 앱(**PlanFlow**)을 구축한다.

---

## 2. 핵심 기능 (MVP)
1. **하이브리드 기획 입력 스튜디오 (`/projects/new`)**
   - PRD 텍스트 붙여넣기 및 `.md`/`.txt` 파일 드래그 앤 드롭 업로드 + 샘플 기획서 프리셋 2종
   - 보완 조건 폼: 프로젝트명, 시작일/목표 마감일, 참여 팀원 선택(잔여 가용시간 표시), 계획 기조(`balanced` 균형 배정 우선 / `speed` 최단 일정 우선)
2. **계층형 WBS 분해 & AI 담당자 배정 (`Gemini API` + 로컬 스마트 폴백)**
   - 마일스톤(`M1 설계·기반`, `M2 핵심 구현`, `M3 검증·배포`) → 에픽 → 직무별 태스크 분해 및 순환 의존성(Cycle) 자동 제거
   - 팀원별 직무(40점) + 기술 스택 일치율(35점) + 잔여 워크로드 여유도(25점) 기반 매칭 점수·추천 사유 생성 및 위상 정렬(Topological Sort) 기반 일정 배치
   - `GEMINI_API_KEY` 미설정/호출 실패 시에도 로컬 규칙 기반 폴백 엔진으로 동일 스키마 결과 보장
3. **HITL 초안 검토, 과부하 경고 & 원클릭 AI 리밸런싱 (`/projects/[id]/review`)**
   - 에픽별 태스크 트리에서 담당자·공수·우선순위·선행 의존성 편집, 태스크 수동 추가/삭제, 담당자 고정(`locked`)
   - 인원 과부하(`>100%`), 의존성 충돌, 목표 마감일 초과 경고 표시
   - **원클릭 AI 리밸런싱**: 여유 인원 재배정(`REASSIGN`) 및 하위 우선순위 일정 순연(`RESCHEDULE`) 대안의 Before/After 비교 모달 후 선택 적용 및 일괄 확정(`Publish`)
4. **3대 실행 뷰 & 간편 역할 전환 (`/projects/[id]`, `/team`)**
   - **칸반 보드**: 드래그 앤 드롭 상태 이동, 담당자 퀵 변경, 선행 블로커 표시, `내 할 일만 보기` 필터
   - **의존성 타임라인/간트**: 주차/일자 타임축, 에픽·담당자 그룹핑, SVG 의존성 화살표 오버레이, 마감선/충돌 강조
   - **팀원별 워크로드 히트맵**: 팀원 × 주차 부하율 히트맵 및 셀 클릭 드릴다운(할당 태스크 목록 + 즉시 재할당)
   - **팀 관리 & 간편 역할 전환**: 팀원 CRUD, 상단 네비게이션 역할 전환기(`LEAD` ↔ `MEMBER`), 데모 시드 초기화

---

## 3. 아키텍처 & 데이터 흐름

```text
[Next.js App Router UI (src/app/, src/components/)]
   │  fetch JSON (/api/*)
   ▼
[API Route Handlers (src/app/api/)]  ── 얇은 컨트롤러, 순수 도메인/DB 조합
   ├──▶ [Domain Engine (src/lib/)]   ── 순수 함수 + Vitest (*.test.ts)
   │      ├── planner.ts   (Gemini REST API via fetch + 로컬 규칙 폴백 + Cycle 제거)
   │      ├── assigner.ts  (직무/스킬/워크로드 스코어링 + 위상 정렬 일정 산정)
   │      ├── rebalancer.ts(과부하/충돌 탐지 + REASSIGN/RESCHEDULE 대안 생성)
   │      └── analytics.ts (칸반/간트/주차별 히트맵 집계)
   └──▶ [Database Layer (src/db/, prisma/)]
          └── SQLite + Prisma ORM (data/dev.db, 시드 데이터 포함)
```

- **보안/환경변수 원칙**: `GEMINI_API_KEY`는 서버 사이드(`src/app/api/**`, `src/lib/planner.ts` 서버 호출부)에서만 `process.env.GEMINI_API_KEY`로 읽으며 클라이언트에 노출하지 않는다.
- **UI 언어**: 모든 사용자 노출 UI 텍스트, 상태 라벨, 추천 사유, 경고 메시지는 한국어로 작성한다.

---

## 4. 공통 도메인 타입 & 모듈 계약 (`src/lib/` 공유 인터페이스)

> Member 1(UI), Member 2(API/DB), Member 3(도메인 엔진)은 아래 타입과 함수 시그니처를 준수하여 병렬 개발한다.

### 4.1 공용 열거형 & 도메인 타입 (`src/lib/types.ts`)
```ts
export type MemberRole = "PM" | "DESIGN" | "FRONTEND" | "BACKEND" | "FULLSTACK" | "QA" | "DEVOPS";
export type AppRole = "LEAD" | "MEMBER";
export type ProjectStatus = "DRAFT" | "ACTIVE" | "ARCHIVED";
export type GenerationMode = "GEMINI" | "FALLBACK";
export type PlanningMode = "balanced" | "speed";
export type Priority = "URGENT" | "HIGH" | "MEDIUM" | "LOW";
export type TaskStatus = "DRAFT" | "BACKLOG" | "IN_PROGRESS" | "IN_REVIEW" | "DONE";

export interface MemberDTO {
  id: string;
  name: string;
  email: string;
  role: MemberRole;
  appRole: AppRole;
  skills: string[];
  weeklyCapacityHours: number;
  avatarColor: string;
}

export interface TaskDTO {
  id: string;
  projectId: string;
  epicId: string | null;
  milestoneTitle?: string;
  title: string;
  description: string;
  requiredRole: MemberRole;
  requiredSkills: string[];
  estimatedHours: number;
  priority: Priority;
  status: TaskStatus;
  assigneeId: string | null;
  matchScore: number | null;
  assignmentReason: string;
  locked: boolean;
  startDate: string; // ISO YYYY-MM-DD
  dueDate: string;   // ISO YYYY-MM-DD
  isDraft: boolean;
  predecessorIds: string[];
}

export interface ProjectWarning {
  id: string;
  level: "INFO" | "WARNING" | "OVERLOAD" | "DEPENDENCY_CONFLICT" | "DEADLINE_EXCEEDED";
  message: string;
  taskId?: string;
  memberId?: string;
}

export interface RebalanceProposal {
  id: string;
  type: "REASSIGN" | "RESCHEDULE";
  taskId: string;
  taskTitle: string;
  fromAssigneeId: string | null;
  toAssigneeId: string | null;
  fromStartDate: string;
  toStartDate: string;
  fromDueDate: string;
  toDueDate: string;
  reason: string;
}

export interface RebalancePreview {
  proposals: RebalanceProposal[];
  beforePeakUtilization: number;
  afterPeakUtilization: number;
  memberMetrics: {
    memberId: string;
    beforeHours: number;
    afterHours: number;
    capacityHours: number;
  }[];
}
```

### 4.2 `src/lib/` 내보내기 함수 시그니처 (Member 3 제공)
- `src/lib/planner.ts`:
  - `generatePlanFromPrd(input: { prdText: string; startDate: string; targetEndDate: string; planningMode: PlanningMode; availableRoles: MemberRole[]; apiKey?: string }): Promise<{ mode: GenerationMode; plan: GeneratedPlan; notes: string[] }>`
  - `removeDependencyCycles<T extends { id: string; predecessorIds: string[] }>(tasks: T[]): T[]`
- `src/lib/assigner.ts`:
  - `assignAndScheduleTasks(input: { tasks: PlannedTask[]; members: MemberDTO[]; existingActiveHours: Record<string, number>; startDate: string; targetEndDate: string; planningMode: PlanningMode }): { tasks: ScheduledTask[]; warnings: ProjectWarning[] }`
- `src/lib/rebalancer.ts`:
  - `detectProjectWarnings(tasks: TaskDTO[], members: MemberDTO[], existingActiveHours: Record<string, number>, targetEndDate: string): ProjectWarning[]`
  - `buildRebalancePreview(tasks: TaskDTO[], members: MemberDTO[], existingActiveHours: Record<string, number>, targetEndDate: string): RebalancePreview`
  - `applyRebalanceProposals(tasks: TaskDTO[], proposals: RebalanceProposal[], selectedIds: string[], members: MemberDTO[], startDate: string): TaskDTO[]`
- `src/lib/analytics.ts`:
  - `buildKanbanColumns(tasks: TaskDTO[]): Record<TaskStatus, TaskDTO[]>`
  - `buildTimelineData(tasks: TaskDTO[], startDate: string, targetEndDate: string)`
  - `buildWorkloadHeatmap(tasks: TaskDTO[], otherActiveTasks: TaskDTO[], members: MemberDTO[], startDate: string, targetEndDate: string)`

---

## 5. 공통 REST API 스펙 (`src/app/api/`)

모든 API는 JSON을 반환하며, 오류 시 `{ "error": "한국어 에러 메시지" }`와 함께 `400`/`404`/`409`/`500`을 반환한다.

### 5.1 `GET /api/projects` & `POST /api/projects`
```json
// POST Request
{
  "title": "사내 AI 회의록 요약 서비스 v1",
  "prdText": "# 개요\n...",
  "startDate": "2026-12-07",
  "targetEndDate": "2026-12-25",
  "memberIds": ["m_pm", "m_design", "m_fe1", "m_be1"],
  "planningMode": "balanced"
}

// POST Response (201)
{
  "project": { "id": "proj_1", "title": "...", "status": "DRAFT", "generationMode": "FALLBACK" },
  "warnings": []
}
```

### 5.2 `GET /api/projects/[id]`
```json
// Response (200)
{
  "project": { "id": "proj_1", "title": "...", "status": "DRAFT", "startDate": "2026-12-07", "targetEndDate": "2026-12-25", "generationMode": "FALLBACK" },
  "milestones": [{ "id": "ms_1", "title": "M1 설계·기반", "targetDate": "2026-12-11", "orderIndex": 0 }],
  "epics": [{ "id": "ep_1", "milestoneId": "ms_1", "title": "인증 및 온보딩", "priority": "HIGH", "orderIndex": 0 }],
  "tasks": [],
  "warnings": [],
  "workload": { "weeks": [], "cells": [] },
  "existingActiveHours": { "m_fe1": 12 }
}
```

### 5.3 `POST /api/projects/[id]/assign`, `POST /api/projects/[id]/rebalance`, `POST /api/projects/[id]/publish`
- `POST /api/projects/[id]/assign`: `{ "overwriteLocked"?: boolean }` → `{ "tasks": [], "warnings": [] }`
- `POST /api/projects/[id]/rebalance`:
  - Preview: `{ "mode": "preview" }` → `{ "preview": RebalancePreview }`
  - Apply: `{ "mode": "apply", "proposalIds": ["prop_1"] }` → `{ "tasks": [], "warnings": [] }`
- `POST /api/projects/[id]/publish`: `{}` → `{ "publishedCount": 12, "projectStatus": "ACTIVE" }` (미배정 태스크 존재 시 `400`)

### 5.4 태스크 & 의존성 CRUD
- `POST /api/tasks`: `{ "projectId", "epicId"?, "title", "requiredRole", "requiredSkills"?, "estimatedHours", "priority"?, "predecessorIds"? }` → `{ "task", "warnings" }`
- `PATCH /api/tasks/[id]`: `{ "status"?, "assigneeId"?, "estimatedHours"?, "priority"?, "locked"?, "startDate"?, "dueDate"? }` → `{ "task", "warnings" }`
- `DELETE /api/tasks/[id]`: `{ "deleted": true }`
- `POST /api/dependencies`: `{ "predecessorId", "successorId" }` → `{ "dependency" }` (순환 의존성 발생 시 `409 Conflict`)
- `DELETE /api/dependencies/[id]`: `{ "deleted": true }`

### 5.5 팀원 관리 & 데모 초기화
- `GET /api/members` → `{ "members": MemberDTO[], "existingActiveHours": Record<string, number> }`
- `POST /api/members` / `PATCH /api/members/[id]` / `DELETE /api/members/[id]`
- `POST /api/demo/reset` → `{ "ok": true }` (기본 팀원 6~7명 + 진행 중 샘플 프로젝트 1개 복원)
- `GET /api/status` → `{ "geminiConfigured": boolean, "model": string }`
