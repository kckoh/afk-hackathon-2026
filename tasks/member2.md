# Member 2 Tasks (Backend & DB)

- **브랜치**: `feat/member2`
- **담당 경로**: `prisma/`, `src/db/`, `src/app/api/`

## 할 일 목록
<!-- 태스크 1개 = 10분 안에 끝낼 수 있는 크기. Done when은 실행 가능한 검증 명령과 기대 출력으로 작성. -->
- [ ] 1. SQLite Prisma 스키마, DB 싱글톤 클라이언트 및 데모 시드 구현: `prisma/schema.prisma` (`Member`, `Project`, `Milestone`, `Epic`, `Task`, `TaskDependency`), `src/db/client.ts`, `prisma/seed.ts` (IT 팀원 7명 + 진행 중 샘플 프로젝트 1개 + 리셋용 시드 함수) 작성.
      **Done when:** `npx prisma validate && test -f src/db/client.ts && test -f prisma/seed.ts` exits 0.
- [ ] 2. 팀원·상태·데모 초기화 API Route Handlers 구현: `src/app/api/members/route.ts` (GET/POST), `src/app/api/members/[id]/route.ts` (PATCH/DELETE), `src/app/api/demo/reset/route.ts` (POST), `src/app/api/status/route.ts` (GET — `GEMINI_API_KEY` 설정 여부 반환).
      **Done when:** `test -f src/app/api/members/route.ts && test -f src/app/api/members/[id]/route.ts && test -f src/app/api/demo/reset/route.ts && test -f src/app/api/status/route.ts && npx tsc --noEmit` exits 0.
- [ ] 3. 프로젝트 계획·배정·리밸런싱·확정 API 구현: `src/app/api/projects/route.ts` (GET/POST — `src/lib/planner` + `src/lib/assigner` 호출), `src/app/api/projects/[id]/route.ts` (GET/DELETE), `src/app/api/projects/[id]/assign/route.ts`, `src/app/api/projects/[id]/rebalance/route.ts` (`preview`/`apply`), `src/app/api/projects/[id]/publish/route.ts`.
      **Done when:** `test -f src/app/api/projects/route.ts && test -f src/app/api/projects/[id]/route.ts && test -f src/app/api/projects/[id]/rebalance/route.ts && test -f src/app/api/projects/[id]/publish/route.ts && npx tsc --noEmit` exits 0.
- [ ] 4. 태스크 & 의존성 CRUD API 구현: `src/app/api/tasks/route.ts` (POST), `src/app/api/tasks/[id]/route.ts` (PATCH/DELETE), `src/app/api/dependencies/route.ts` (POST — 순환 의존성 시 409 반환), `src/app/api/dependencies/[id]/route.ts` (DELETE).
      **Done when:** `test -f src/app/api/tasks/route.ts && test -f src/app/api/tasks/[id]/route.ts && test -f src/app/api/dependencies/route.ts && test -f src/app/api/dependencies/[id]/route.ts && npx tsc --noEmit` exits 0.
