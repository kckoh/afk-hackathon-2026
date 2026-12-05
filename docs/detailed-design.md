# 상세 설계 문서: 기획 기반 AI 업무 계획 및 배정 웹 앱 (가칭: PlanFlow)

> **문서 목적**: 기획(PRD)이 완료된 직후, 이를 계층형 업무(WBS)로 분해하고 팀원의 직무·기술 스택·워크로드에 맞춰 최적 배정한 뒤 칸반·타임라인·워크로드 뷰로 실행 관리하는 독립형 웹 앱의 아키텍처, 데이터 모델, 핵심 알고리즘, API 및 UI/UX 상세 스펙을 정의한다.

---

## 1. 서비스 개요 및 범위

### 1.1 핵심 문제 정의
- **기존 문제**: 기획서(PRD) 작성 후 PM/리드가 수작업으로 태스크를 쪼개고, 의존성을 파악하고, 팀원별 현재 업무량과 기술 스택을 일일이 확인해 배정하는 데 많은 시간과 인지 부하가 발생한다.
- **해결 방향**: 기획서 입력만으로 **WBS 분해 → 일정/공수 추정 → 최적 담당자 추천 → 부하/충돌 검증 및 리밸런싱 → 리드 검토 후 일괄 확정(HITL) → 3대 실행 뷰 추적**까지 단일 워크스페이스에서 완결한다.

### 1.2 타겟 사용자 및 역할
| 역할 | 코드 | 주요 책임 및 권한 |
| :--- | :--- | :--- |
| **프로젝트 리드 / PM** | `LEAD` | 기획서 입력, AI 계획/배정 초안 검토·수정, 리밸런싱 적용, 일괄 확정(Publish), 팀원 관리 |
| **팀원 (개발자/디자이너 등)** | `MEMBER` | 배정된 태스크 확인("내 할 일"), 태스크 상태 변경(칸반), 개인 워크로드 확인 |

> **인증 모델**: 초기 MVP에서는 복잡한 회원가입 대신 **DB 연동 + 상단 역할/사용자 빠른 전환(Switch User)** 기능을 제공하여 리드와 팀원 시점을 즉시 오가며 협업·시연할 수 있도록 설계한다.

---

## 2. 전체 사용자 흐름 (End-to-End Workflow)

```mermaid
flowchart LR
    A["1. 기획 입력\n(PRD 텍스트/MD + 보완 폼)"] --> B["2. AI 업무 계획 생성\n(마일스톤/에픽/태스크 + 의존성 + 공수)"]
    B --> C["3. AI 담당자 매칭\n(직무/스킬 + 잔여 가용시간 기반)"]
    C --> D{"4. 초안 검토 (HITL)\n과부하/충돌 발생?"}
    D -- 예 --> E["원클릭 AI 리밸런싱\n(재배정/일정 조정 대안 선택)"]
    E --> D
    D -- 아니오 / 검토 완료 --> F["5. 일괄 확정 (Publish)"]
    F --> G["6. 실행 및 추적\n(칸반 / 타임라인 / 워크로드 히트맵)"]
```

### 단계별 상세 흐름
1. **기획 입력 (하이브리드 입력)**
   - 사용자가 기획서/PRD 텍스트를 붙여넣거나 `.md`/`.txt` 파일을 업로드한다.
   - 우측 보완 폼에서 **프로젝트명, 목표 시작일/마감일, 참여 팀원 풀, 우선순위 기조(일정 준수 vs 부하 균형)** 등 누락되기 쉬운 메타데이터를 입력한다.
2. **계층형 업무 계획 생성**
   - AI 엔진(Gemini API 또는 로컬 규칙 폴백)이 기획서를 파싱하여 **마일스톤 → 에픽 → 직무별 태스크**를 도출한다.
   - 각 태스크에 **필요 직무, 기술 스택 태그, 예상 공수(시간), 선후 의존성, 초기 일정**을 부여한다.
3. **초안 검토 및 HITL(Human-in-the-Loop) 배정 조정**
   - 생성된 초안은 `DRAFT` 상태로 **검토 스튜디오**에 표시된다.
   - AI가 각 태스크에 추천 담당자와 **추천 사유(예: "React/TS 스킬 일치 + 잔여 가용 18h")**를 표시한다.
   - 특정 팀원의 주당 가용 시간을 초과하거나 의존성 선후 일정이 역전되면 **과부하/충돌 경고**가 즉시 표시된다.
   - 리드가 **원클릭 AI 리밸런싱**을 누르면 여유 인원에게 재배정하거나 일정을 순연하는 대안(Before/After)을 비교한 뒤 적용할 수 있다.
4. **일괄 확정(Publish) 및 실행 추적**
   - 리드가 검토를 마치고 **일괄 확정**을 클릭하면 태스크들이 `BACKLOG`로 전환되어 **칸반 보드**, **의존성 타임라인/간트**, **워크로드 히트맵**에 즉시 반영된다.

---

## 3. 시스템 아키텍처

### 3.1 기술 스택
- **프레임워크**: Next.js (App Router, TypeScript)
- **스타일링**: Tailwind CSS (한국어 기본 UI)
- **데이터베이스**: SQLite + Prisma ORM (`data/dev.db` 로컬 파일 저장, Git 제외)
- **AI 엔진**: Gemini API (`process.env.GEMINI_API_KEY`, 서버에서 `fetch`로 REST API 호출) + **로컬 규칙 기반 폴백 엔진**
- **테스트**: Vitest (`lib/*.test.ts` 단위 테스트)

### 3.2 레이어 분리 및 디렉터리 구조
비즈니스 로직의 테스트 가능성과 유지보수성을 위해 **순수 도메인 로직(`lib/`)**과 **DB/API 어댑터**를 엄격히 분리한다.

```text
devfest/
├── prisma/
│   ├── schema.prisma          # SQLite 데이터 모델 정의
│   └── seed.ts                # 데모용 IT 팀원/진행중 프로젝트 시드 데이터
├── data/                      # SQLite DB 파일 저장 (gitignore)
├── src/
│   ├── app/
│   │   ├── page.tsx           # 메인 대시보드 / 프로젝트 목록 & 워크스페이스 진입
│   │   ├── projects/
│   │   │   ├── new/page.tsx   # 기획 입력 & AI 분석 스튜디오
│   │   │   └── [id]/
│   │   │       ├── review/page.tsx    # 초안 검토 & 배정 확정(HITL)
│   │   │       └── page.tsx           # 실행 뷰 (칸반 / 타임라인 / 워크로드 탭)
│   │   ├── team/page.tsx      # 팀원 프로필·스킬·가용시간 관리 & 시드 리셋
│   │   └── api/               # Route Handlers (얇은 컨트롤러, lib/ 호출)
│   ├── components/            # UI 컴포넌트 (한국어 텍스트)
│   ├── db/
│   │   └── client.ts          # PrismaClient 싱글톤
│   └── lib/                   # 순수 도메인 함수 (상대 경로 import, 외부 의존성 최소화)
│       ├── types.ts           # 공용 도메인 타입
│       ├── planner.ts         # 기획 파싱 + WBS 분해 (Gemini + 폴백)
│       ├── planner.test.ts
│       ├── assigner.ts        # 직무/스킬/워크로드 스코어링 + 일정 산정
│       ├── assigner.test.ts
│       ├── rebalancer.ts      # 과부하·충돌 탐지 + 리밸런싱 대안 생성
│       ├── rebalancer.test.ts
│       ├── analytics.ts       # 칸반/간트/워크로드 히트맵 데이터 집계
│       └── analytics.test.ts
└── .env.example               # GEMINI_API_KEY, DATABASE_URL 예시
```

> **아키텍처 원칙**:
> 1. `src/lib/*` 파일들은 순수 함수로 작성하며 `@/` 별칭 대신 상대 경로(`../` 등)를 사용하여 Vitest가 추가 설정 없이 즉시 실행되도록 한다.
> 2. API Route와 UI 컴포넌트는 도메인 계산(점수 산정, 과부하 판정, 의존성 정렬 등)을 직접 구현하지 않고 반드시 `src/lib/` 함수를 호출한다.
> 3. `GEMINI_API_KEY`가 없거나 호출이 실패/타임아웃(예: 15초)되면 에러로 중단하지 않고 즉시 **로컬 규칙 기반 폴백**으로 전환하며, UI 상단에 현재 모드(`Gemini AI 모드` / `로컬 스마트 폴백 모드`)를 투명하게 표기한다.

---

## 4. 데이터베이스 설계 (Prisma + SQLite)

### 4.1 ERD

```mermaid
erDiagram
    Member ||--o{ Task : "assignedTasks"
    Project ||--o{ Milestone : "has"
    Project ||--o{ Epic : "has"
    Project ||--o{ Task : "has"
    Milestone ||--o{ Epic : "groups"
    Epic ||--o{ Task : "contains"
    Task ||--o{ TaskDependency : "predecessor"
    Task ||--o{ TaskDependency : "successor"

    Member {
        string id PK
        string name
        string role
        string appRole
        string skillsJson
        float weeklyCapacityHours
        string avatarColor
    }
    Project {
        string id PK
        string title
        string prdText
        string constraintsJson
        datetime startDate
        datetime targetEndDate
        string status
        string generationMode
    }
    Milestone {
        string id PK
        string projectId FK
        string title
        datetime targetDate
        int orderIndex
    }
    Epic {
        string id PK
        string projectId FK
        string milestoneId FK
        string title
        string description
        string priority
        int orderIndex
    }
    Task {
        string id PK
        string projectId FK
        string epicId FK
        string title
        string description
        string requiredRole
        string requiredSkillsJson
        float estimatedHours
        string priority
        string status
        string assigneeId FK
        float matchScore
        string assignmentReason
        datetime startDate
        datetime dueDate
        boolean isDraft
    }
    TaskDependency {
        string id PK
        string predecessorId FK
        string successorId FK
        string type
    }
```

### 4.2 주요 필드 및 열거 값 규약
SQLite 호환성을 위해 배열은 JSON 문자열(`skillsJson`, `requiredSkillsJson`)로 저장하고, 상태/역할 값은 애플리케이션 타입과 동기화한다.

- **`Member.role` (직무)**: `PM` | `DESIGN` | `FRONTEND` | `BACKEND` | `FULLSTACK` | `QA` | `DEVOPS`
- **`Member.appRole` (앱 권한)**: `LEAD` | `MEMBER`
- **`Project.status`**: `DRAFT` (초안 검토중) | `ACTIVE` (확정·진행중) | `ARCHIVED`
- **`Project.generationMode`**: `GEMINI` | `FALLBACK`
- **`Task.priority`**: `URGENT` | `HIGH` | `MEDIUM` | `LOW`
- **`Task.status`**: `DRAFT` | `BACKLOG` | `IN_PROGRESS` | `IN_REVIEW` | `DONE`
- **`TaskDependency.type`**: `FINISH_TO_START` (선행 태스크 종료 후 후행 태스크 시작)

### 4.3 `prisma/schema.prisma` 초안
```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "sqlite"
  url      = env("DATABASE_URL")
}

model Member {
  id                  String   @id @default(cuid())
  name                String
  email               String   @unique
  role                String   // PM | DESIGN | FRONTEND | BACKEND | FULLSTACK | QA | DEVOPS
  appRole             String   @default("MEMBER") // LEAD | MEMBER
  skillsJson          String   @default("[]")     // JSON string: string[]
  weeklyCapacityHours Float    @default(32)       // 주당 순수 작업 가능 시간
  avatarColor         String   @default("#3B82F6")
  createdAt           DateTime @default(now())
  tasks               Task[]
}

model Project {
  id              String      @id @default(cuid())
  title           String
  prdText         String
  constraintsJson String      @default("{}") // 보완 폼 메타데이터(우선순위 기조 등)
  startDate       DateTime
  targetEndDate   DateTime
  status          String      @default("DRAFT") // DRAFT | ACTIVE | ARCHIVED
  generationMode  String      @default("FALLBACK") // GEMINI | FALLBACK
  createdAt       DateTime    @default(now())
  updatedAt       DateTime    @updatedAt
  milestones      Milestone[]
  epics           Epic[]
  tasks           Task[]
}

model Milestone {
  id         String   @id @default(cuid())
  projectId  String
  project    Project  @relation(fields: [projectId], references: [id], onDelete: Cascade)
  title      String
  targetDate DateTime
  orderIndex Int      @default(0)
  epics      Epic[]
}

model Epic {
  id          String     @id @default(cuid())
  projectId   String
  project     Project    @relation(fields: [projectId], references: [id], onDelete: Cascade)
  milestoneId String?
  milestone   Milestone? @relation(fields: [milestoneId], references: [id], onDelete: SetNull)
  title       String
  description String     @default("")
  priority    String     @default("MEDIUM")
  orderIndex  Int        @default(0)
  tasks       Task[]
}

model Task {
  id                 String           @id @default(cuid())
  projectId          String
  project            Project          @relation(fields: [projectId], references: [id], onDelete: Cascade)
  epicId             String?
  epic               Epic?            @relation(fields: [epicId], references: [id], onDelete: SetNull)
  title              String
  description        String           @default("")
  requiredRole       String           // PM | DESIGN | FRONTEND | BACKEND | FULLSTACK | QA | DEVOPS
  requiredSkillsJson String           @default("[]")
  estimatedHours     Float            @default(8)
  priority           String           @default("MEDIUM")
  status             String           @default("DRAFT")
  assigneeId         String?
  assignee           Member?          @relation(fields: [assigneeId], references: [id], onDelete: SetNull)
  matchScore         Float?
  assignmentReason   String           @default("")
  startDate          DateTime
  dueDate            DateTime
  isDraft            Boolean          @default(true)
  createdAt          DateTime         @default(now())
  updatedAt          DateTime         @updatedAt
  predecessors       TaskDependency[] @relation("SuccessorTask")
  successors         TaskDependency[] @relation("PredecessorTask")
}

model TaskDependency {
  id            String @id @default(cuid())
  predecessorId String
  successorId   String
  type          String @default("FINISH_TO_START")
  predecessor   Task   @relation("PredecessorTask", fields: [predecessorId], references: [id], onDelete: Cascade)
  successor     Task   @relation("SuccessorTask", fields: [successorId], references: [id], onDelete: Cascade)

  @@unique([predecessorId, successorId])
}
```

---

## 5. 핵심 도메인 알고리즘 상세 (`src/lib/`)

### 5.1 기획서 파싱 & 계층형 WBS 생성 (`lib/planner.ts`)

#### A. Gemini API 모드 (`GEMINI_API_KEY` 존재 시)
- **모델**: `gemini-2.5-flash` (빠른 응답과 JSON 구조화 출력에 최적화)
- **요청 방식**: Gemini REST `generateContent` 엔드포인트에 `responseMimeType: "application/json"` 및 엄격한 JSON 스키마 프롬프트 전달.
- **입력 컨텍스트**: `prdText`, `startDate`, `targetEndDate`, 보완 조건(팀 구성 역할 목록, 우선순위 기조).
- **출력 스키마**:
  ```ts
  interface GeneratedPlan {
    milestones: { tempId: string; title: string; targetOffsetDays: number }[];
    epics: { tempId: string; milestoneTempId: string; title: string; description: string; priority: Priority }[];
    tasks: {
      tempId: string;
      epicTempId: string;
      title: string;
      description: string;
      requiredRole: Role;
      requiredSkills: string[];
      estimatedHours: number;
      priority: Priority;
      dependsOnTempIds: string[];
    }[];
  }
  ```
- **후처리 검증**: AI 응답에서 존재하지 않는 `tempId` 참조 제거 및 **순환 의존성(Cycle) 탐지·제거**를 `lib/planner.ts`에서 반드시 수행한다.

#### B. 로컬 규칙 기반 폴백 엔진 (키 미설정 또는 API 오류 시)
1. **문단/헤딩/불릿 파싱**:
   - `#`, `##` 헤딩 또는 번호 매김(`1.`, `2.`) 섹션을 **에픽** 후보로 추출한다.
   - 각 에픽 하위의 `-`, `*`, 기능 문장을 **기능 단위**로 추출한다. (구조화된 헤딩이 없으면 문장 단위로 3~5개 기본 에픽 생성)
2. **직무·스킬 태깅 및 표준 파이프라인 분해**:
   - 키워드 사전 기반 추론:
     - `UI, 화면, 대시보드, 폼, 컴포넌트, 반응형` → `DESIGN` / `FRONTEND` (`Figma`, `React`, `TypeScript`, `Tailwind`)
     - `API, DB, 인증, 로그인, 저장, 스키마, 배치` → `BACKEND` (`Node.js`, `TypeScript`, `SQL`, `API`)
     - `테스트, 검증, QA, 배포` → `QA` / `DEVOPS`
   - 단일 기능이 복합적이면 자동으로 `[디자인/기획] → [백엔드 API] → [프론트엔드 연동] → [검증]` 태스크 세트로 분해하고 `dependsOnTempIds`로 선후 관계를 자동 연결한다.
3. **공수 휴리스틱**: 기본 6~16시간 범위로 복잡도 키워드(`연동`, `인증`, `실시간`, `차트`, `알림` 등) 개수에 따라 가중치를 부여한다.

---

### 5.2 담당자 매칭 & 일정 자동 배치 (`lib/assigner.ts`)

#### A. 팀원 가용성(Capacity) 모델
다른 **활성(`ACTIVE`) 프로젝트**에서 이미 배정된 `BACKLOG | IN_PROGRESS | IN_REVIEW` 상태 태스크의 공수를 합산하여 팀원별 기간 내 잔여 가용 시간을 계산한다.
- 프로젝트 기간(주 단위): `projectWeeks = max(1, ceil(totalDays / 7))`
- 팀원 $m$의 기간 내 총 가용 시간: `totalCap(m) = m.weeklyCapacityHours * projectWeeks`
- 현재 할당된 공수(타 프로젝트 + 현재 배정 루프 누적): `usedHours(m)`
- 잔여 가용률: `availabilityRatio(m) = clamp((totalCap(m) - usedHours(m)) / totalCap(m), -1, 1)`

#### B. 매칭 점수 공식 (0 ~ 100점)
태스크 $t$와 팀원 $m$에 대한 적합도 점수 `score(t, m)`:
1. **직무 적합도 (최대 40점)**
   - 정확히 일치 (`m.role === t.requiredRole`): `40점`
   - `FULLSTACK`이 `FRONTEND` 또는 `BACKEND` 대체 시: `32점`
   - 인접 직무(`PM`↔`QA`, `DESIGN`↔`FRONTEND` 등): `15점`
   - 그 외: `0점`
2. **기술 스택 일치율 (최대 35점)**
   - `matchedSkills = intersection(m.skills, t.requiredSkills)`
   - `requiredSkills.length === 0`이면 기본 `25점`, 아니면 `35 * (matchedSkills.length / t.requiredSkills.length)`
3. **워크로드 여유도 (최대 25점)**
   - 배정 후 예상 부하율 `projectedUtil = (usedHours(m) + t.estimatedHours) / totalCap(m)`
   - `projectedUtil <= 0.8`: `25점`
   - `0.8 < projectedUtil <= 1.0`: `25 * (1 - (projectedUtil - 0.8) / 0.2) * 0.6 + 10` (점진 감소)
   - `projectedUtil > 1.0` (과부하): `-20점` 페널티 (단, 직무 가능한 인원이 한 명뿐이면 최선 후보로 선택하되 과부하 경고 플래그 생성)

#### C. 우선 배정 순서 & 의존성 기반 일정 산정
1. **배정 순서**: 의존성 차수(Topological Order) 및 `priority`(`URGENT` > `HIGH` > `MEDIUM` > `LOW`) 내림차순으로 태스크를 순회하며 탐욕적(Greedy) 배정 + `usedHours(m)` 실시간 누적.
2. **일정 산정**:
   - 선행 태스크가 없으면 `project.startDate`부터 시작.
   - 선행 태스크들이 있으면 `startDate = max(predecessor.dueDate) + 1일(또는 다음 영업일)`.
   - 소요 일수: `durationDays = max(1, ceil(t.estimatedHours / 6))` (하루 순수 집중 6시간 기준)으로 `dueDate` 산출.
   - **추천 사유 자동 생성**: 예) `"백엔드 직무 일치 · 필요 스킬(API, SQL) 100% 보유 · 배정 후 주간 부하율 75%"`

---

### 5.3 과부하·충돌 감지 및 원클릭 리밸런싱 (`lib/rebalancer.ts`)

#### A. 경고 감지 조건
1. **인원 과부하 (`OVERLOAD`)**: 특정 주차 또는 프로젝트 전체 기준 팀원 부하율 `utilization > 100%` (`85% ~ 100%`는 `WARNING` 주의 단계로 표시)
2. **의존성 일정 충돌 (`DEPENDENCY_CONFLICT`)**: `predecessor.dueDate > successor.startDate` 인 경우
3. **목표 마감일 초과 (`DEADLINE_EXCEEDED`)**: `task.dueDate > project.targetEndDate` 인 경우

#### B. 원클릭 AI 리밸런싱 대안 생성
리드가 **"AI 리밸런싱 제안"**을 실행하면 다음 2가지 전략을 순차 적용해 개선된 변경안 목록(`RebalanceProposal[]`)을 반환한다:
1. **전략 1 — 여유 인원 재배정 (`REASSIGN`)**:
   - 과부하 팀원($u > 100\%$)에게 배정된 태스크 중, 직무/풀스택 호환이 가능하고 배정 후에도 부하율이 `95%` 이하로 유지되는 다른 팀원($m'$)이 있는 태스크를 찾아 이동을 제안한다.
   - 우선순위 `LOW`/`MEDIUM` 태스크부터 이동 대상으로 삼아 핵심 태스크의 전문성을 유지한다.
2. **전략 2 — 일정 순연 (`RESCHEDULE`)**:
   - 대체 인원이 없어 과부하가 남는 경우, 같은 담당자의 태스크들을 우선순위 순으로 정렬한 뒤 하위 우선순위 태스크의 시작일/마감일을 다음 여유 주차로 순연(Shift)한다.
   - 후속 의존 태스크(`successors`)의 시작일/마감일도 연쇄적으로 재계산하여 의존성 충돌이 발생하지 않도록 보장한다.
3. **제안서 출력 형태**:
   - 변경 전후 팀원별 최고 부하율(Before vs After), 태스크별 변경 내역(담당자 변경 또는 일정 이동), 사유 요약을 반환하여 리드가 체크박스로 선택 적용할 수 있게 한다.

---

### 5.4 3대 실행 뷰 데이터 집계 (`lib/analytics.ts`)
- **칸반 보드 집계**: 상태별 컬럼(`BACKLOG`, `IN_PROGRESS`, `IN_REVIEW`, `DONE`) 그룹핑 + 필터(에픽, 담당자, 우선순위, 내 태스크만).
- **의존성 타임라인/간트 계산**: 프로젝트 시작~종료(또는 최대 `dueDate`)까지의 주차/일자 축 계산, 에픽별 태스크 바 위치(`leftPercent`, `widthPercent`), 의존성 화살표 좌표(`fromTaskId`, `toTaskId`), 지연/충돌 태스크 식별.
- **워크로드 히트맵 집계**: 각 팀원 × 각 주차(Week 1 ~ Week N)에 걸친 태스크의 일별 공수 안분 계산 → 주차별 할당 시간, 가용 시간, 부하율(`%`), 상태 등급(`여유 <60%`, `적정 60~85%`, `주의 85~100%`, `과부하 >100%`).

---

## 6. REST API 명세 (Next.js App Router)

모든 API는 JSON으로 통신하며, 에러 시 `{ error: string, details?: unknown }` 형식으로 적절한 HTTP 상태 코드(`400`, `404`, `409`, `500`)를 반환한다.

| 메서드 & 경로 | 설명 | 주요 요청 본문 / 쿼리 | 주요 응답 |
| :--- | :--- | :--- | :--- |
| `GET /api/projects` | 프로젝트 목록 및 요약 통계 조회 | - | `{ projects: ProjectSummary[] }` |
| `POST /api/projects` | 새 프로젝트 생성 + 1차 기획 분석 및 배정 초안 자동 실행 | `{ title, prdText, startDate, targetEndDate, constraints }` | `{ project, generationMode, warnings }` |
| `GET /api/projects/[id]` | 프로젝트 상세(마일스톤, 에픽, 태스크, 의존성, 경고, 히트맵) 조회 | - | `{ project, milestones, epics, tasks, dependencies, warnings, workload }` |
| `POST /api/projects/[id]/replan` | 기획서 수정 후 WBS 재분해 및 재추론 | `{ prdText?, constraints? }` | `{ tasks, warnings, generationMode }` |
| `POST /api/projects/[id]/assign` | 현재 프로젝트의 미배정/초안 태스크 일괄 AI 재매칭 | `{ overwriteManual?: boolean }` | `{ tasks, warnings }` |
| `POST /api/projects/[id]/rebalance` | 원클릭 리밸런싱 대안 계산 또는 선택한 제안 적용 | `{ mode: "preview" \| "apply", proposalIds?: string[] }` | `{ proposals, beforeMetrics, afterMetrics }` |
| `POST /api/projects/[id]/publish` | `DRAFT` 상태 태스크 일괄 확정 (`BACKLOG` 전환, 프로젝트 `ACTIVE`) | `{}` | `{ publishedCount, projectStatus }` |
| `POST /api/tasks` | 수동 태스크 추가 | `{ projectId, epicId?, title, requiredRole, estimatedHours, ... }` | `{ task, warnings }` |
| `PATCH /api/tasks/[id]` | 태스크 수정(상태 변경, 담당자 드래그 변경, 일정/공수 수정) | `{ status?, assigneeId?, startDate?, dueDate?, estimatedHours?, priority? }` | `{ task, warnings }` |
| `DELETE /api/tasks/[id]` | 태스크 삭제 | - | `{ deleted: true }` |
| `POST /api/dependencies` | 의존성 추가 (순환 의존성 검증 후 `409` 반환 가능) | `{ predecessorId, successorId }` | `{ dependency }` |
| `DELETE /api/dependencies/[id]` | 의존성 제거 | - | `{ deleted: true }` |
| `GET /api/members` | 팀원 목록 및 현재 활성 워크로드 요약 조회 | - | `{ members }` |
| `POST /api/members` | 팀원 추가 | `{ name, email, role, appRole, skills, weeklyCapacityHours }` | `{ member }` |
| `PATCH /api/members/[id]` | 팀원 프로필/스킬/가용시간 수정 | `{ role?, skills?, weeklyCapacityHours?, appRole? }` | `{ member }` |
| `POST /api/demo/reset` | 데모용 시드 데이터 초기화 (팀원 6명 + 진행중 샘플 프로젝트 1개 + 초안 테스트용 PRD 프리셋) | `{}` | `{ ok: true }` |

> **역할 전환 상태 유지**: 상단 사용자/역할 전환기는 브라우저 쿠키(또는 로컬 상태 + API 헤더/파라미터)로 현재 선택된 `Member` ID를 유지하며, 별도 비밀번호 로그인 없이 즉시 `LEAD` / `MEMBER` 시점을 전환할 수 있다.

---

## 7. UI/UX 상세 설계 (한국어 기본)

### 7.1 글로벌 레이아웃 & 정보 구조 (IA)
- **상단 네비게이션 바**:
  - 좌측: 서비스 로고 (`PlanFlow`), 프로젝트 선택 드롭다운, `+ 새 기획 분석` CTA 버튼
  - 중앙: 현재 프로젝트 내 탭 전환 (`초안 검토/확정` — DRAFT일 때 강조 | `칸반 보드` | `의존성 타임라인` | `워크로드 히트맵`)
  - 우측: `팀 관리` 링크, AI 모드 배지(`Gemini 연동` / `로컬 폴백`), **현재 사용자 전환기** (예: `김리드 (PM · LEAD)` ↔ `박프론트 (FRONTEND · MEMBER)`)

### 7.2 핵심 화면별 기능 명세

#### 화면 1: 기획 입력 & AI 분석 스튜디오 (`/projects/new`)
- **좌측 (60%) — 기획서(PRD) 입력 영역**:
  - 프로젝트 제목 입력, 마크다운 에디터 텍스트 영역, `.md`/`.txt` 파일 드래그 앤 드롭 업로드
  - 빠른 시연을 위한 **샘플 기획서 불러오기 버튼 2종** (예: *"사내 AI 회의록 요약 서비스 v1"*, *"커머스 정산 대시보드 개편"*)
- **우측 (40%) — 보완 조건 폼**:
  - 시작일 / 목표 마감일 선택
  - 참여 가능 팀원 체크박스 (기본 전체 선택, 인원별 현재 잔여 가용 시간 미리보기)
  - 계획 기조 선택: `균형 배정 우선` / `최단 일정 우선`
  - **하단 주 CTA**: `AI 업무 계획 및 배정안 생성` (로딩 중 단계별 진행 메시지 표시: *기획 파싱 중 → 태스크 분해 중 → 담당자 매칭 중*)

#### 화면 2: 초안 검토 & 배정 확정 스튜디오 (`/projects/[id]/review`)
- **상단 요약 배너**:
  - 총 에픽 수, 총 태스크 수, 총 예상 공수, 예상 완료일, **감지된 경고 건수(과부하 N건, 일정 충돌 M건)**
  - 우측 액션: `AI 리밸런싱 제안 보기` 버튼, `일괄 확정 (Publish)` 주요 버튼
- **중앙 — 계층형 WBS & 배정 테이블**:
  - 마일스톤 / 에픽별 그룹핑, 접기/펼치기 지원
  - 각 태스크 행: 태스크명, 필요 직무 배지, 필요 스킬 태그, 예상 공수(인라인 수정 가능), 선행 태스크 배지, 일정, **추천 담당자 드롭다운(추천 점수 및 추천 사유 툴팁 포함)**
  - 과부하가 걸린 담당자 또는 일정 충돌이 있는 행에는 주황/빨강 경고 아이콘 및 상세 사유 표시
- **모달 — 원클릭 AI 리밸런싱 제안**:
  - 변경 전/후 팀원 부하율 비교 막대그래프
  - 제안 항목별 체크박스 (`[태스크 X] 김백엔드 → 이풀스택 재배정`, `[태스크 Y] 마감일 3일 순연`) + `선택 항목 적용` 버튼

#### 화면 3: 칸반 보드 (`/projects/[id]?tab=kanban`)
- **상단 필터 바**: 에픽 필터, 담당자 필터, 우선순위 필터, **`내 할 일만 보기` 토글** (팀원 역할 전환 시 기본 활성화 옵션)
- **4개 컬럼**: `백로그 (BACKLOG)` | `진행 중 (IN_PROGRESS)` | `리뷰 중 (IN_REVIEW)` | `완료 (DONE)`
- **카드 구성**: 우선순위 배지, 태스크 제목, 에픽 태그, 담당자 아바타, 예상 공수(`8h`), 마감일(임박/지연 시 강조), 선행 태스크 미완료 시 `대기중(블로커)` 표시
- **인터랙션**: 드래그 앤 드롭 또는 카드 내 퀵 셀렉트로 상태 및 담당자 즉시 변경 (변경 시 워크로드 실시간 재계산)

#### 화면 4: 의존성 타임라인 / 간트 (`/projects/[id]?tab=timeline`)
- **타임축**: 프로젝트 시작~마감일 기준 주차/일자 그리드
- **좌측 트리 + 우측 간트 바**:
  - 에픽별 접기/펼치기, 태스크 바에 담당자 색상 및 이름 표시
  - 선행 → 후행 태스크 간 SVG 베지어 곡선 화살표 연결
  - 선행 태스크보다 시작일이 빠르거나 마감일을 초과하는 바는 빨간 테두리로 강조

#### 화면 5: 팀원별 워크로드 히트맵 (`/projects/[id]?tab=workload`)
- **히트맵 테이블**: 행 = 팀원(직무, 주당 가용시간), 열 = 프로젝트 주차(`1주차`, `2주차`...)
- **셀 색상 스케일**:
  - `< 60%`: 연한 초록 (여유)
  - `60% ~ 85%`: 파랑/에메랄드 (적정)
  - `85% ~ 100%`: 노랑/주황 (주의)
  - `> 100%`: 빨강 (과부하 경고)
- **드릴다운 패널**: 특정 팀원/주차 셀 클릭 시 해당 기간에 배정된 태스크 목록(타 프로젝트 포함)과 다른 인원으로 즉시 재할당하는 퀵 액션 제공

#### 화면 6: 팀 관리 & 데모 설정 (`/team`)
- 팀원 추가/수정/삭제 (이름, 직무, 앱 권한 `LEAD/MEMBER`, 보유 스킬 태그, 주당 가용 시간)
- Gemini API 연동 상태 확인 (`GEMINI_API_KEY` 설정 여부)
- `데모 데이터 초기화` 버튼 (시연 중 데이터 꼬임 방지)

---

## 8. 테스트 전략 & 품질 기준

### 8.1 도메인 단위 테스트 (`Vitest`)
모든 `src/lib/*.ts` 파일은 대응하는 `*.test.ts`를 가지며, 다음 핵심 불변식을 검증한다:
1. **`planner.test.ts`**:
   - 마크다운 PRD 폴백 파서가 최소 1개 이상의 에픽/태스크 및 유효한 직무 태그를 생성하는지 검증
   - 순환 의존성(`A -> B -> A`) 입력 시 사이클 제거 후 유효한 DAG를 반환하는지 검증
2. **`assigner.test.ts`**:
   - 직무와 스킬이 일치하는 팀원이 그렇지 않은 팀원보다 높은 `matchScore`를 받는지 검증
   - 타 프로젝트로 이미 포화된 팀원보다 여유가 있는 팀원을 우선 추천하는지 검증
   - 선행 태스크 종료일 이후로 후행 태스크의 `startDate`가 배치되는지 검증
3. **`rebalancer.test.ts`**:
   - 부하율 `> 100%` 발생 시 `OVERLOAD` 경고를 정확히 탐지하는지 검증
   - 대체 가능 인원이 있을 때 `REASSIGN` 제안 생성 후 최대 부하율이 실제로 감소하는지 검증
   - 대체 인원이 없을 때 `RESCHEDULE` 제안이 후속 의존 태스크 일정까지 함께 순연하여 충돌을 일으키지 않는지 검증
4. **`analytics.test.ts`**:
   - 주차별 공수 안분 및 히트맵 부하율 계산 정확도 검증

### 8.2 보안 및 운영 수칙
- `GEMINI_API_KEY`는 서버 사이드(`src/app/api/**` 및 `src/lib/planner.ts` 서버 호출부)에서만 `process.env.GEMINI_API_KEY`로 읽으며 클라이언트로 절대 노출하지 않는다.
- `.env`와 `data/`(SQLite DB 파일)는 `.gitignore`에 등록해 커밋을 방지한다.
- 앱 실행 중 백그라운드 데몬을 방치하지 않고 개발/테스트 사이클을 명확히 관리한다.

---

## 9. 권장 구현 로드맵 (Iteration Plan)

각 단계는 독립적으로 검증 가능한 단위로 분할한다.

| 단계 | 작업 내용 | 완료 기준 |
| :--- | :--- | :--- |
| **Phase 1** | Next.js + Tailwind + Prisma(SQLite) + Vitest 초기 세팅 및 시드 데이터(`prisma/seed.ts`) 구축 | DB 마이그레이션 및 시드 실행 성공, 기본 앱 기동 |
| **Phase 2** | 순수 도메인 엔진(`lib/planner`, `lib/assigner`, `lib/rebalancer`, `lib/analytics`) 및 단위 테스트 작성 | `vitest run` 전 테스트 통과, 폴백 & Gemini 연동 검증 |
| **Phase 3** | API Route Handlers 구현 (`projects`, `tasks`, `dependencies`, `members`, `demo/reset`) | API 통합 동작 및 순환 의존성/에러 처리 확인 |
| **Phase 4** | 기획 입력 스튜디오(`/projects/new`) & 초안 검토/리밸런싱/확정 화면(`/projects/[id]/review`) 구현 | 샘플 PRD 입력 → 초안 생성 → 리밸런싱 → 일괄 확정 E2E 동작 |
| **Phase 5** | 3대 실행 뷰(칸반 보드, 의존성 타임라인, 워크로드 히트맵) & 팀 관리(`/team`) 및 역할 전환 UI 구현 | 전체 UI 한국어 적용, 드래그/상태 변경 시 워크로드 실시간 반영 |
| **Phase 6** | 통합 QA, 엣지 케이스 보완(빈 상태, API 키 미설정 폴백 시연, 빌드 검증) | `npm run build` 및 `vitest run` 에러 없이 통과 |
