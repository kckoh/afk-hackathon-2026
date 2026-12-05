# AGENTS.md — 4인 팀 & Ralph 에이전트 공용 규칙

> `/grill-me`로 주제가 확정되면 아래 `[미정]` 항목을 채워 `main`에 커밋하세요.

## 1. 프로젝트 개요
- **프로젝트명**: `[미정]`
- **한 줄 설명**: `[미정]`
- **기술 스택**: `[미정 — 예: Next.js + FastAPI + Google ADK]`

## 2. 4인 역할 및 폴더 소유권 (충돌 방지)
각 에이전트(Ralph)는 **반드시 본인에게 배정된 폴더, 본인 `tasks/memberN.md`, `progress.txt`만 수정**합니다.

| 멤버 | 브랜치 | 담당 영역 | 수정 가능 경로 | 작업 목록 |
| :--- | :--- | :--- | :--- | :--- |
| Member 1 | `feat/member1` | `[예: Frontend]` | `frontend/` | `tasks/member1.md` |
| Member 2 | `feat/member2` | `[예: Backend]` | `backend/` | `tasks/member2.md` |
| Member 3 | `feat/member3` | `[예: Agent]` | `agent/` | `tasks/member3.md` |
| Member 4 | `feat/member4` | `[예: Infra/Test]` | `infra/`, `tests/` | `tasks/member4.md` |

## 3. Ralph 실행 규칙 (필수 준수)
1. **한 번에 작업 1개만**: 할당된 `tasks/memberN.md`에서 가장 위에 있는 미완료(`- [ ]`) 항목 **딱 1개**만 구현한다.
2. **스펙 준수**: API 및 데이터 구조는 `docs/SPEC.md`를 따른다. 스펙 변경이 필요하면 임의로 수정하지 말고 작업을 중단한다.
3. **경계 엄수**: 본인 담당 폴더 외의 파일이나 다른 멤버의 `tasks/*.md`는 절대 수정하지 않는다.
4. **검증 (`Done when`) 필수**:
   - 각 태스크의 `Done when` 기준을 실제 명령으로 실행해 통과함을 확인한다.
   - **검증 통과 시**: `tasks/memberN.md`에서 해당 항목을 `- [x]`로 표시하고, `progress.txt`에 `TASK <id> DONE — <요약>` 한 줄을 추가한 뒤, 코드 + `tasks/memberN.md` + `progress.txt`를 함께 단일 `git commit` 한다.
   - **검증 실패 시**: 수정 후 재검증한다. 끝내 통과하지 못하면 `[ ]` 그대로 두고, `progress.txt`에 `TASK <id> BLOCKED — <사유>`를 기록한 뒤 커밋하지 않고 종료한다.
5. **비밀정보 금지**: `.env`나 API Key를 절대 코드나 커밋에 포함하지 않는다.
6. **종료**: 다음 태스크로 넘어가지 말고 1개 완료 후 즉시 종료한다.
