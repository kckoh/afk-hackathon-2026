# Member 3 Tasks (AI & Domain Engine)

- **브랜치**: `feat/member3`
- **담당 경로**: `src/lib/`

## 할 일 목록
<!-- 태스크 1개 = 10분 안에 끝낼 수 있는 크기. Done when은 실행 가능한 검증 명령과 기대 출력으로 작성. -->
- [x] 1. 공용 도메인 타입 및 기획 파서/WBS 분해 엔진 구현: `src/lib/types.ts` (`docs/SPEC.md` 4.1절 전체 DTO 정의), `src/lib/planner.ts` (Gemini REST API `fetch` 호출 + `GEMINI_API_KEY` 미설정/실패 시 마크다운·키워드 기반 로컬 폴백 파서 + `removeDependencyCycles`), `src/lib/planner.test.ts` (상대 경로 import).
      **Done when:** `npx vitest run src/lib/planner.test.ts` exits 0.
- [x] 2. 담당자 스코어링·매칭 및 위상 정렬 스케줄러 구현: `src/lib/assigner.ts` (직무 40점 + 기술스택 35점 + 잔여 가용률 25점 스코어링, `balanced`/`speed` planningMode 가중치, 한국어 추천 사유 생성, 근무일 기준 선후 의존성 일정 배치), `src/lib/assigner.test.ts`.
      **Done when:** `npx vitest run src/lib/assigner.test.ts` exits 0.
- [x] 3. 과부하·충돌 감지 및 원클릭 리밸런싱 엔진 구현: `src/lib/rebalancer.ts` (`detectProjectWarnings`, `buildRebalancePreview` — 여유 인원 재배정 `REASSIGN` 및 하위 우선순위 일정 순연 `RESCHEDULE`, `applyRebalanceProposals`), `src/lib/rebalancer.test.ts`.
      **Done when:** `npx vitest run src/lib/rebalancer.test.ts` exits 0.
- [ ] 4. 3대 실행 뷰 데이터 집계 순수 함수 구현: `src/lib/analytics.ts` (`buildKanbanColumns`, `buildTimelineData` — 간트 바 위치 및 의존성 엣지 좌표, `buildWorkloadHeatmap` — 팀원 × 주차 부하율 및 타 프로젝트 합산), `src/lib/analytics.test.ts`.
      **Done when:** `npx vitest run src/lib/analytics.test.ts` exits 0.
