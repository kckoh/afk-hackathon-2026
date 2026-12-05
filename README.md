# PlanFlow — 기획 기반 AI 업무 계획·배정 웹 앱

기획서(PRD)를 붙여넣으면 **마일스톤 → 에픽 → 직무별 태스크**로 분해하고, 팀원의 직무·기술 스택·잔여 가용 시간을 따져 담당자와 일정을 추천합니다. 과부하·일정 충돌은 **원클릭 AI 리밸런싱**으로 조정하고, 리드가 검토 후 **일괄 확정**하면 칸반·의존성 타임라인·워크로드 히트맵에서 실행을 추적합니다.

- 스택: Next.js 15 (App Router, TypeScript) · Tailwind CSS 4 · Prisma 6 + SQLite · Vitest · Gemini REST API
- 상세 설계: [`docs/SPEC.md`](docs/SPEC.md), [`docs/detailed-design.md`](docs/detailed-design.md)
- DevFest 2026 AFKathon 4인 팀 프로젝트 (Antigravity CLI `agy` + Ralph Loop)

---

## 빠른 실행

필요 환경: **Node.js 20 이상**, npm

```bash
# 1) 의존성 설치
npm install

# 2) 환경 변수 파일 만들기 (DATABASE_URL 이 여기 들어 있어 Prisma 명령에 필요)
cp .env.example .env

# 3) SQLite DB 생성 + 데모 데이터(팀원 7명 + 진행 중 샘플 프로젝트 1개) 넣기
mkdir -p data
npm run db:push
npm run db:seed

# 4) 개발 서버
npm run dev            # http://localhost:3000
```

데모 중 데이터가 꼬이면 `/team` 화면의 **데모 데이터 초기화** 버튼(또는 `npm run db:seed`, `POST /api/demo/reset`)으로 언제든 처음 상태로 되돌릴 수 있습니다.

---

## Gemini API 키 (`GEMINI_API_KEY`) — 없어도 동작합니다

| 상태 | 동작 |
| :--- | :--- |
| `.env` 에 `GEMINI_API_KEY` 설정 | **Gemini AI 모드** — Gemini REST API 로 기획서를 분석해 WBS 생성 |
| `GEMINI_API_KEY` 미설정 (`GEMINI_API_KEY=` 처럼 값을 비우거나 줄 삭제) | **로컬 스마트 폴백 모드** — 마크다운 헤딩/불릿 + 키워드 규칙으로 같은 형식의 계획 생성 |
| 키는 있지만 호출 실패·타임아웃 | 에러로 멈추지 않고 자동으로 폴백 모드로 전환 |

> `.env.example` 을 그대로 복사하면 `your_gemini_api_key_here` 가 "키가 있는 것"으로 인식돼 매번 Gemini 호출을 시도한 뒤 폴백합니다. 키가 없다면 값을 비워 두세요 (`GEMINI_API_KEY=`).

- 키 발급: [Google AI Studio](https://aistudio.google.com/apikey) → `.env` 의 `GEMINI_API_KEY=` 에 붙여넣기 → 서버 재시작
- 현재 모드는 화면 상단 배지와 `GET /api/status` (`{ "geminiConfigured": true/false }`) 로 확인할 수 있습니다.
- 키는 서버에서만 `process.env.GEMINI_API_KEY` 로 읽고, 응답이나 클라이언트 코드에 절대 노출하지 않습니다. **`.env` 는 커밋하지 마세요.**
- 시연/심사 환경처럼 키가 없는 곳에서는 별도 설정 없이 폴백 모드로 바로 실행하면 됩니다.

---

## 스크립트

| 명령 | 설명 |
| :--- | :--- |
| `npm run dev` | 개발 서버 (http://localhost:3000) |
| `npm run build` / `npm start` | 프로덕션 빌드 / 실행 |
| `npm test` | Vitest 전체 단위 테스트 (`src/**/*.test.ts`, `tests/**/*.test.ts`) |
| `npm run db:push` | `prisma/schema.prisma` 를 SQLite(`data/dev.db`)에 반영 |
| `npm run db:seed` | 데모 데이터로 초기화 (`prisma/seed.ts`) |
| `node scripts/smoke.mjs` | 통합 스모크 테스트 (아래 참고) |

---

## 테스트 & 통합 검증

```bash
# 단위 테스트 (DB 불필요)
npx vitest run

# 통합 스모크 테스트: 빌드 후 실행하면 next start 로 서버를 띄워 주요 API 흐름을 검사하고,
# 끝나면 서버를 종료합니다. 전부 통과하면 마지막 줄에 SMOKE_OK 를 출력합니다.
npm run db:push && npm run build && node scripts/smoke.mjs

# 이미 떠 있는 서버를 검사하려면
SMOKE_BASE_URL=http://localhost:3000 node scripts/smoke.mjs

# 실행 중인 서버 대상 API E2E (기본 vitest 실행에서는 건너뜀)
SMOKE_BASE_URL=http://localhost:3000 npx vitest run tests/api
```

스모크 시나리오: 상태 확인 → 데모 리셋 → 팀원/프로젝트 조회 → 샘플 기획서로 프로젝트 생성 → 상세 조회 → 리밸런싱 미리보기 → 태스크 추가 → 순환 의존성 409 확인 → AI 재배정 → 일괄 확정 → 상태 변경 → 팀원 추가/삭제(중복 409) → 404 확인 → 정리(프로젝트 삭제 + 데모 리셋).

> 스모크 테스트는 데모 데이터를 초기화합니다. 시연용 DB에 직접 만든 데이터가 있다면 먼저 백업하세요.

---

## 프로젝트 구조

```text
prisma/           schema.prisma, seed.ts           (Member 2)
src/app/api/      REST API Route Handlers           (Member 2)
src/db/           Prisma 클라이언트, DTO 변환, 조회  (Member 2)
src/lib/          순수 도메인 엔진 + 단위 테스트     (Member 3)
                  planner · assigner · rebalancer · analytics
src/app/, src/components/  한국어 UI                (Member 1)
tests/, scripts/  단위·E2E 테스트, 스모크 스크립트   (Member 4)
data/             SQLite DB 파일 (git 제외)
```

API 요청/응답 형식은 [`docs/SPEC.md` 5절](docs/SPEC.md)을 따릅니다. 모든 에러는 `{ "error": "한국어 메시지" }` 와 함께 400/404/409/500 으로 반환됩니다.

---

## 팀 작업 방식 (4인 Ralph Loop)

[GDGCampusKorea/Devfest_AFK_Antigravity_Ralph_Guide](https://github.com/GDGCampusKorea/Devfest_AFK_Antigravity_Ralph_Guide) 기반 4인 병렬 확장판입니다.

### 관련 파일
- `AGENTS.md` — 4인 팀 공용 규칙 및 폴더 소유권 (충돌 방지용)
- `docs/SPEC.md` — 프로젝트 설계 및 API/데이터 스펙
- `tasks/member1.md` ~ `member4.md` — 팀원별 작업 체크리스트 (`Done when` 검증 기준 포함)
- `progress.txt` — Ralph 작업 진행/차단(`BLOCKED`) 로그
- `preflight.sh` — 실행 전 `git`, `agy`, 로그인, 실제 파일 쓰기 도구 호출 점검
- `ralph.sh` — `agy -p` 기반 Ralph 자율 반복 실행 스크립트 (잠금, 정체 감지, 타임아웃, `caffeinate`)
- `.env.example` — 개인별 Google AI Studio API Key 및 DB 경로 템플릿

### 1. 개인 환경 세팅 & 사전 점검 (4명 각자)
```bash
cp .env.example .env
# (API 키가 필요하면 .env에 본인 Google AI Studio API Key 입력)

# 사전 점검 (실제 agy 도구 호출까지 테스트, 빠른 점검은 --quick)
bash preflight.sh
```

### 2. 주제 선정 & 설계 (`/grill-me`)
`agy`를 실행해 `/grill-me`로 아이디어를 구체화한 뒤, 아래 문서를 채워 `main`에 커밋합니다. (`{{ }}` 빈칸이 남아 있으면 `ralph.sh`가 시작을 막아줍니다.)
1. `docs/SPEC.md` (기능 + API/데이터 스펙)
2. `AGENTS.md` (기술 스택 + 4명 담당 폴더 확정)
3. `tasks/member1.md` ~ `tasks/member4.md` (각자 할 일 + `Done when` 검증 명령)

### 3. 각자 브랜치에서 Ralph 실행
`main`에서 직접 돌리지 말고 **반드시 본인 브랜치**에서 실행하세요.
```bash
git checkout -b feat/member1

# 기본 실행 (계정 기본 모델, 최대 15회 반복)
bash ralph.sh tasks/member1.md

# 시간 예산 30분 지정 실행 (기본값 30분)
RALPH_MINUTES=30 bash ralph.sh tasks/member1.md
```

### 4. 주기적 통합
- 기능 단위가 끝날 때마다 PR을 올려 `main`에 머지하고, 다른 팀원은 `git pull origin main`으로 최신 스펙/코드를 반영한 뒤 계속 진행합니다.
