# Member 1 Tasks (Frontend UI)

- **브랜치**: `feat/member1`
- **담당 경로**: `src/components/`, `src/app/layout.tsx`, `src/app/globals.css`, `src/app/page.tsx`, `src/app/projects/`, `src/app/team/`

## 할 일 목록
<!-- 태스크 1개 = 10분 안에 끝낼 수 있는 크기. Done when은 실행 가능한 검증 명령과 기대 출력으로 작성. -->
- [ ] 1. 앱 레이아웃, 한국어 글로벌 네비게이션, 역할 전환기(`LEAD` ↔ `MEMBER`) 및 대시보드(`/`) 구현: `src/app/layout.tsx`, `src/app/globals.css`, `src/components/RoleContext.tsx`, `src/components/Navbar.tsx`, `src/app/page.tsx` 작성 (`docs/SPEC.md` 2, 4, 5절 준수).
      **Done when:** `test -f src/components/Navbar.tsx && test -f src/components/RoleContext.tsx && grep -q "LEAD" src/components/RoleContext.tsx && npx tsc --noEmit` exits 0.
- [ ] 2. 기획 입력 & AI 분석 스튜디오(`/projects/new`) 구현: `src/app/projects/new/page.tsx`, `src/components/NewProjectStudio.tsx` 작성 (PRD 텍스트 붙여넣기, `.md/.txt` 드래그 앤 드롭 업로드, 샘플 기획서 프리셋 2종, 시작/마감일·참여 팀원·계획 기조 `balanced`/`speed` 선택 폼, `/api/projects` POST 연동).
      **Done when:** `test -f src/app/projects/new/page.tsx && test -f src/components/NewProjectStudio.tsx && grep -q "기획서" src/components/NewProjectStudio.tsx && npx tsc --noEmit` exits 0.
- [ ] 3. 초안 검토 & AI 리밸런싱 스튜디오(`/projects/[id]/review`) 구현: `src/app/projects/[id]/review/page.tsx`, `src/components/ReviewStudio.tsx`, `src/components/RebalanceModal.tsx` 작성 (계층형 WBS 테이블, 담당자·공수·우선순위·의존성 수정, 태스크 추가/삭제, 과부하 경고, Before/After AI 리밸런싱 모달 및 선택 적용, 일괄 확정 Publish).
      **Done when:** `test -f src/app/projects/[id]/review/page.tsx && test -f src/components/RebalanceModal.tsx && grep -q "확정" src/components/ReviewStudio.tsx && npx tsc --noEmit` exits 0.
- [ ] 4. 3대 실행 뷰(`/projects/[id]`) 및 팀 관리(`/team`) 구현: `src/app/projects/[id]/page.tsx`, `src/components/KanbanBoard.tsx`(드래그 앤 드롭·내 할 일 필터·담당자 퀵 변경), `src/components/DependencyTimeline.tsx`(SVG 의존성 연결선·마감선), `src/components/WorkloadHeatmap.tsx`(셀 클릭 드릴다운·재배정), `src/app/team/page.tsx`(팀원 CRUD·데모 리셋) 작성.
      **Done when:** `test -f src/components/KanbanBoard.tsx && test -f src/components/DependencyTimeline.tsx && test -f src/components/WorkloadHeatmap.tsx && test -f src/app/team/page.tsx && npm run build` exits 0.
