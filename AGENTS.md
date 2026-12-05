# AGENTS.md — 4인 팀 & Ralph 에이전트 공용 규칙

> `/grill-me`로 확정된 **PlanFlow** 프로젝트 규칙입니다. 모든 에이전트는 아래 경계와 규칙을 엄격히 준수합니다.

## 1. 프로젝트 개요
- **프로젝트명**: `PlanFlow` (기획 기반 AI 업무 계획 및 배정 웹 앱)
- **한 줄 설명**: IT·프로덕트 개발팀이 기획(PRD) 완료 직후 이를 계층형 WBS(마일스톤→에픽→태스크)와 의존성·일정으로 분해하고, 팀원의 직무·스킬·워크로드 기반으로 최적 배정 및 리밸런싱한 뒤 칸반·타임라인·워크로드 뷰로 실행 관리하는 한국어 웹 앱
- **기술 스택**: Next.js (App Router + TypeScript) + Tailwind CSS + SQLite/Prisma + Vitest + Gemini REST API (`process.env.GEMINI_API_KEY`, 미설정 시 로컬 규칙 기반 폴백)

## 2. 4인 역할 및 폴더 소유권 (충돌 방지)
각 에이전트(Ralph)는 **반드시 본인에게 배정된 폴더, 본인 `tasks/memberN.md`, `progress.txt`만 수정**합니다.

| 멤버 | 브랜치 | 담당 영역 | 수정 가능 경로 | 작업 목록 |
| :--- | :--- | :--- | :--- | :--- |
| Member 1 | `feat/member1` | Frontend UI (기획 입력, HITL 검토, 3대 실행 뷰, 팀 관리, 한국어 UI) | `src/components/`, `src/app/layout.tsx`, `src/app/globals.css`, `src/app/page.tsx`, `src/app/projects/`, `src/app/team/` | `tasks/member1.md` |
| Member 2 | `feat/member2` | Backend & DB (Prisma/SQLite 스키마·시드, API Route Handlers) | `prisma/`, `src/db/`, `src/app/api/` | `tasks/member2.md` |
| Member 3 | `feat/member3` | AI & Domain Engine (`src/lib/` 순수 도메인 함수 + Vitest 단위 테스트) | `src/lib/` | `tasks/member3.md` |
| Member 4 | `feat/member4` | Infra, Config & QA (Next.js/Tailwind/Vitest 설정, E2E 스모크 테스트, README) | `package.json`, `package-lock.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `vitest.config.ts`, `tests/`, `scripts/`, `README.md` | `tasks/member4.md` |

## 3. 공통 아키텍처 & 품질 가드레일
- **스펙 단일 진실 원천**: 타입·API 요청/응답 형식은 `docs/SPEC.md` 및 `docs/detailed-design.md`를 따릅니다.
- **순수 도메인 분리**: 비즈니스 로직(파싱, 배정 스코어링, 리밸런싱, 집계)은 `src/lib/`의 순수 함수로 두고, 상대 경로(`../`, `./`) import를 사용해 Vitest가 별도 설정 없이 동작하게 합니다. API와 UI는 `src/lib/`를 호출만 하고 중복 구현하지 않습니다.
- **보안 및 폴백**: `GEMINI_API_KEY`는 절대 코드에 하드코딩하지 않고 서버에서만 `process.env.GEMINI_API_KEY`로 읽으며, 키가 없어도 로컬 규칙 기반 폴백 모드로 완벽히 동작해야 합니다.
- **한국어 UI**: 사용자에게 노출되는 모든 라벨, 버튼, 경고, 추천 사유는 한국어로 작성합니다.
- **DB 및 데몬 관리**: `data/`, `.env`, `*.db`는 절대 커밋하지 않으며, 테스트용으로 띄운 서버는 검증 직후 반드시 종료합니다.

## 4. Ralph 실행 규칙 (필수 준수)
1. **한 번에 작업 1개만**: 할당된 `tasks/memberN.md`에서 가장 위에 있는 미완료(`- [ ]`) 항목 **딱 1개**만 구현한다.
2. **스펙 준수**: API 및 데이터 구조는 `docs/SPEC.md`를 따른다. 스펙 변경이 필요하면 임의로 수정하지 말고 작업을 중단한다.
3. **경계 엄수**: 본인 담당 폴더 외의 파일이나 다른 멤버의 `tasks/*.md`는 절대 수정하지 않는다.
4. **검증 (`Done when`) 필수**:
   - 각 태스크의 `Done when` 기준을 실제 명령으로 실행해 통과함을 확인한다.
   - **검증 통과 시**: `tasks/memberN.md`에서 해당 항목을 `- [x]`로 표시하고, `progress.txt`에 `TASK <id> DONE — <요약>` 한 줄을 추가한 뒤, 코드 + `tasks/memberN.md` + `progress.txt`를 함께 단일 `git commit` 한다.
   - **검증 실패 시**: 수정 후 재검증한다. 끝내 통과하지 못하면 `[ ]` 그대로 두고, `progress.txt`에 `TASK <id> BLOCKED — <사유>`를 기록한 뒤 커밋하지 않고 종료한다.
5. **비밀정보 금지**: `.env`나 API Key를 절대 코드나 커밋에 포함하지 않는다.
6. **종료**: 다음 태스크로 넘어가지 말고 1개 완료 후 즉시 종료한다.
