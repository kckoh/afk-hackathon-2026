# afk-hackathon-2026

4인 팀을 위한 **Antigravity CLI (`agy`) + Ralph Loop** 해커톤 기본 세팅입니다.  
([GDGCampusKorea/Devfest_AFK_Antigravity_Ralph_Guide](https://github.com/GDGCampusKorea/Devfest_AFK_Antigravity_Ralph_Guide) 기반 4인 병렬 확장판)

## 디렉터리 구조
- `AGENTS.md` — 4인 팀 공용 규칙 및 폴더 소유권 (충돌 방지용)
- `docs/SPEC.md` — 프로젝트 설계 및 API/데이터 스펙
- `tasks/member1.md` ~ `member4.md` — 팀원별 작업 체크리스트 (`Done when` 검증 기준 포함)
- `progress.txt` — Ralph 작업 진행/차단(`BLOCKED`) 로그
- `preflight.sh` — 실행 전 `git`, `agy`, 로그인, 실제 파일 쓰기 도구 호출 점검
- `ralph.sh` — `agy -p` 기반 Ralph 자율 반복 실행 스크립트 (잠금, 정체 감지, 타임아웃, `caffeinate`)
- `.env.example` — 개인별 Google AI Studio API Key 템플릿

---

## 시작 순서

### 1. 개인 환경 세팅 & 사전 점검 (4명 각자)
```bash
cp .env.example .env
# (API 키가 필요하면 .env에 본인 Google AI Studio API Key 입력)

# 사전 점검 (실제 agy 도구 호출까지 테스트, 빠른 점검은 --quick)
bash preflight.sh
```

### 2. 주제 선정 & 설계 (`/grill-me`)
주제가 정해지지 않았다면 `agy`를 실행해 `/grill-me`로 아이디어를 구체화한 뒤, 아래 문서를 채워 `main`에 커밋합니다. (`{{ }}` 빈칸이 남아 있으면 `ralph.sh`가 시작을 막아줍니다.)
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
