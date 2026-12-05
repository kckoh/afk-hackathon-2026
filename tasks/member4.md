# Member 4 Tasks (Infra, Config & QA)

- **브랜치**: `feat/member4`
- **담당 경로**: `package.json`, `package-lock.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `vitest.config.ts`, `tests/`, `scripts/`, `README.md`

## 할 일 목록
<!-- 태스크 1개 = 10분 안에 끝낼 수 있는 크기. Done when은 실행 가능한 검증 명령과 기대 출력으로 작성. -->
- [x] 1. Next.js(App Router + TypeScript) + Tailwind CSS + Prisma(SQLite) + Vitest 초기 프로젝트 설정 및 스크립트(`dev`, `build`, `start`, `lint`, `test`, `db:push`, `db:seed`) 구성 (`package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `vitest.config.ts`).
      **Done when:** `test -f package.json && test -f tsconfig.json && test -f vitest.config.ts && node -e "const p=require('./package.json'); if(!p.dependencies.next||!p.devDependencies.vitest) process.exit(1)"` exits 0.
- [x] 2. 통합 스모크 테스트 스크립트(`scripts/smoke.mjs`) 및 API/E2E 검증 테스트(`tests/`) 골격, 프로젝트 실행 가이드(`README.md`) 작성 (`GEMINI_API_KEY` 미설정 시 폴백 모드 실행 안내 포함).
      **Done when:** `test -f scripts/smoke.mjs && test -d tests && grep -q "GEMINI_API_KEY" README.md` exits 0.
- [ ] 3. 팀 병합 후 전체 통합 검증: Prisma DB push/seed 실행, Vitest 전체 단위/통합 테스트, 프로덕션 빌드 및 `scripts/smoke.mjs` 실행 검증(종료 시 서버 프로세스 정리 포함).
      **Done when:** `npx vitest run && npm run build && node scripts/smoke.mjs` prints `SMOKE_OK` and exits 0.
