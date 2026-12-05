#!/usr/bin/env node
/**
 * PlanFlow 통합 스모크 테스트
 *
 *   npm run build && node scripts/smoke.mjs
 *
 * - SMOKE_BASE_URL 이 없으면 `next start` 로 프로덕션 서버를 직접 띄우고, 끝나면 반드시 종료한다.
 * - SMOKE_BASE_URL=http://localhost:3000 처럼 지정하면 이미 떠 있는 서버를 검사한다 (서버는 건드리지 않음).
 * - 주요 API 흐름(데모 리셋 → 팀원 → 프로젝트 생성/조회 → 리밸런싱 → 태스크/의존성 → 확정 → 정리)을
 *   순서대로 호출하고, 모두 통과하면 마지막 줄에 `SMOKE_OK` 를 출력하고 0으로 종료한다.
 * - 실패하면 `SMOKE_FAIL: <사유>` 를 출력하고 1로 종료한다.
 *
 * 환경 변수
 *   SMOKE_BASE_URL      이미 실행 중인 서버 주소 (선택)
 *   SMOKE_PORT          직접 띄울 서버 포트 (기본 3100)
 *   SMOKE_BOOT_TIMEOUT  서버 기동 대기 ms (기본 60000)
 *   SMOKE_REQ_TIMEOUT   요청 1건 타임아웃 ms (기본 60000, Gemini 호출 고려)
 */
import { spawn } from "node:child_process";

const PORT = Number(process.env.SMOKE_PORT || 3100);
const EXTERNAL_BASE = process.env.SMOKE_BASE_URL?.replace(/\/$/, "");
const BASE = EXTERNAL_BASE || `http://127.0.0.1:${PORT}`;
const BOOT_TIMEOUT = Number(process.env.SMOKE_BOOT_TIMEOUT || 60_000);
const REQ_TIMEOUT = Number(process.env.SMOKE_REQ_TIMEOUT || 60_000);

let server = null;
let serverLog = "";

/* ------------------------------------------------------------------ */
/* 유틸                                                                 */
/* ------------------------------------------------------------------ */

class SmokeError extends Error {}

function assert(cond, message) {
  if (!cond) throw new SmokeError(message);
}

function step(name) {
  console.log(`  ✓ ${name}`);
}

function isoDate(d) {
  return d.toISOString().slice(0, 10);
}

function nextMonday(from = new Date()) {
  const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
  const add = ((8 - d.getUTCDay()) % 7) || 7;
  d.setUTCDate(d.getUTCDate() + add);
  return d;
}

async function api(method, path, body, { expect = [200, 201] } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), REQ_TIMEOUT);
  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers: body === undefined ? {} : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: ctrl.signal,
    });
  } catch (err) {
    throw new SmokeError(`${method} ${path} 요청 실패: ${err?.name === "AbortError" ? "타임아웃" : err?.message}`);
  } finally {
    clearTimeout(timer);
  }
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    throw new SmokeError(`${method} ${path} 응답이 JSON이 아닙니다 (HTTP ${res.status}): ${text.slice(0, 200)}`);
  }
  const allowed = Array.isArray(expect) ? expect : [expect];
  assert(
    allowed.includes(res.status),
    `${method} ${path} → HTTP ${res.status} (기대: ${allowed.join("/")}) ${JSON.stringify(data)?.slice(0, 300)}`,
  );
  return { status: res.status, data };
}

/* ------------------------------------------------------------------ */
/* 서버 기동/종료                                                        */
/* ------------------------------------------------------------------ */

async function startServer() {
  if (EXTERNAL_BASE) {
    console.log(`▶ 외부 서버 사용: ${BASE}`);
  } else {
    console.log(`▶ next start -p ${PORT} 로 서버 기동`);
    server = spawn("npx", ["next", "start", "-p", String(PORT)], {
      env: { ...process.env, PORT: String(PORT), NEXT_TELEMETRY_DISABLED: "1" },
      stdio: ["ignore", "pipe", "pipe"],
      detached: process.platform !== "win32", // 프로세스 그룹 단위로 종료하기 위함
      shell: process.platform === "win32",
    });
    const collect = (chunk) => {
      serverLog += chunk.toString();
      if (serverLog.length > 20_000) serverLog = serverLog.slice(-20_000);
    };
    server.stdout.on("data", collect);
    server.stderr.on("data", collect);
    server.on("exit", (code) => {
      if (code !== null && code !== 0) serverLog += `\n[server exited with code ${code}]`;
    });
  }

  const deadline = Date.now() + BOOT_TIMEOUT;
  while (Date.now() < deadline) {
    if (server && server.exitCode !== null) break;
    try {
      const res = await fetch(`${BASE}/api/status`);
      if (res.ok) return;
    } catch {
      /* 아직 기동 중 */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new SmokeError(
    `서버가 ${BOOT_TIMEOUT / 1000}초 안에 응답하지 않았습니다. 먼저 \`npm run build\` 를 했는지 확인하세요.`,
  );
}

async function stopServer() {
  if (!server || server.exitCode !== null) return;
  const kill = (sig) => {
    try {
      if (process.platform === "win32") spawn("taskkill", ["/pid", String(server.pid), "/T", "/F"]);
      else process.kill(-server.pid, sig);
    } catch {
      /* 이미 종료됨 */
    }
  };
  kill("SIGTERM");
  const exited = await Promise.race([
    new Promise((r) => server.once("exit", () => r(true))),
    new Promise((r) => setTimeout(() => r(false), 5000)),
  ]);
  if (!exited) kill("SIGKILL");
}

/* ------------------------------------------------------------------ */
/* 시나리오                                                              */
/* ------------------------------------------------------------------ */

const SAMPLE_PRD = `# 사내 AI 회의록 요약 서비스 v1

## 1. 회의 녹음 업로드
- 회의 음성 파일 업로드 화면과 업로드 API
- 업로드 진행률 표시 UI

## 2. AI 요약 생성
- 음성 텍스트 변환 후 요약 생성 API 연동
- 요약 결과 저장 DB 스키마

## 3. 요약 공유 대시보드
- 팀별 회의록 목록 대시보드 화면
- 요약 결과 슬랙 알림 연동

## 4. 검증 및 배포
- 요약 품질 QA 테스트
- 운영 배포 파이프라인
`;

async function run() {
  // 1. 상태
  const status = await api("GET", "/api/status");
  assert(typeof status.data?.geminiConfigured === "boolean", "status.geminiConfigured 가 boolean 이 아닙니다");
  step(`GET /api/status (${status.data.geminiConfigured ? "Gemini 모드" : "로컬 폴백 모드"})`);

  // 2. 데모 초기화
  const reset = await api("POST", "/api/demo/reset", {});
  assert(reset.data?.ok === true, "demo/reset 응답에 ok:true 가 없습니다");
  step("POST /api/demo/reset");

  // 3. 팀원
  const membersRes = await api("GET", "/api/members");
  const members = membersRes.data?.members;
  assert(Array.isArray(members) && members.length >= 6, "시드 팀원이 6명 이상이어야 합니다");
  assert(membersRes.data.existingActiveHours && typeof membersRes.data.existingActiveHours === "object", "existingActiveHours 누락");
  step(`GET /api/members (${members.length}명)`);

  // 4. 프로젝트 목록 (시드 ACTIVE 프로젝트)
  const list = await api("GET", "/api/projects");
  assert(Array.isArray(list.data?.projects) && list.data.projects.some((p) => p.status === "ACTIVE"), "진행 중 샘플 프로젝트가 없습니다");
  step(`GET /api/projects (${list.data.projects.length}개)`);

  // 5. 새 기획 분석
  const start = nextMonday();
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 18);
  const created = await api(
    "POST",
    "/api/projects",
    {
      title: "스모크 테스트 — 사내 AI 회의록 요약 서비스",
      prdText: SAMPLE_PRD,
      startDate: isoDate(start),
      targetEndDate: isoDate(end),
      memberIds: members.map((m) => m.id),
      planningMode: "balanced",
    },
    { expect: 201 },
  );
  const projectId = created.data?.project?.id;
  assert(projectId, "생성된 project.id 가 없습니다");
  assert(["GEMINI", "FALLBACK"].includes(created.data.generationMode), "generationMode 값이 올바르지 않습니다");
  assert(Array.isArray(created.data.warnings), "warnings 배열이 없습니다");
  step(`POST /api/projects (${created.data.generationMode}, 태스크 ${created.data.taskCount ?? "?"}개)`);

  try {
    // 6. 상세
    const detail = await api("GET", `/api/projects/${projectId}`);
    const tasks = detail.data?.tasks;
    assert(Array.isArray(tasks) && tasks.length > 0, "생성된 태스크가 없습니다");
    assert(Array.isArray(detail.data.milestones) && Array.isArray(detail.data.epics), "milestones/epics 누락");
    assert(detail.data.workload !== undefined, "workload 누락");
    step(`GET /api/projects/[id] (태스크 ${tasks.length}개, 마일스톤 ${detail.data.milestones.length}개)`);

    // 7. 리밸런싱 미리보기
    const preview = await api("POST", `/api/projects/${projectId}/rebalance`, { mode: "preview" });
    assert(Array.isArray(preview.data?.preview?.proposals), "preview.proposals 배열이 없습니다");
    step(`POST /api/projects/[id]/rebalance preview (제안 ${preview.data.preview.proposals.length}건)`);

    // 8. 수동 태스크 추가 (첫 태스크를 선행으로)
    const first = tasks[0];
    const qa = members.find((m) => m.role === "QA") ?? members[0];
    const added = await api(
      "POST",
      "/api/tasks",
      {
        projectId,
        title: "스모크 수동 추가 태스크",
        requiredRole: "QA",
        estimatedHours: 4,
        priority: "LOW",
        predecessorIds: [first.id],
        assigneeId: qa.id,
      },
      { expect: 201 },
    );
    const manualId = added.data?.task?.id;
    assert(manualId && added.data.task.predecessorIds.includes(first.id), "수동 태스크/선행 의존성 생성 실패");
    step("POST /api/tasks");

    // 9. 순환 의존성 → 409
    await api("POST", "/api/dependencies", { predecessorId: manualId, successorId: first.id }, { expect: 409 });
    step("POST /api/dependencies 순환 → 409");

    // 10. AI 재배정
    const assigned = await api("POST", `/api/projects/${projectId}/assign`, {});
    assert(Array.isArray(assigned.data?.tasks), "assign 응답에 tasks 가 없습니다");
    step("POST /api/projects/[id]/assign");

    // 11. 미배정 태스크 수동 배정 후 확정
    for (const t of assigned.data.tasks.filter((x) => !x.assigneeId)) {
      const pick = members.find((m) => m.role === t.requiredRole) ?? members[0];
      await api("PATCH", `/api/tasks/${t.id}`, { assigneeId: pick.id });
    }
    const published = await api("POST", `/api/projects/${projectId}/publish`, {});
    assert(published.data?.projectStatus === "ACTIVE", "publish 후 프로젝트가 ACTIVE 가 아닙니다");
    step(`POST /api/projects/[id]/publish (${published.data.publishedCount}건 확정)`);

    // 12. 칸반 상태 이동
    const moved = await api("PATCH", `/api/tasks/${manualId}`, { status: "IN_PROGRESS" });
    assert(moved.data?.task?.status === "IN_PROGRESS", "태스크 상태 변경 실패");
    step("PATCH /api/tasks/[id] 상태 변경");

    // 13. 팀원 추가/삭제
    const email = `smoke-${Date.now()}@planflow.dev`;
    const newMember = await api(
      "POST",
      "/api/members",
      { name: "스모크", email, role: "QA", skills: ["QA"], weeklyCapacityHours: 20 },
      { expect: 201 },
    );
    await api("POST", "/api/members", { name: "중복", email, role: "QA" }, { expect: 409 });
    await api("DELETE", `/api/members/${newMember.data.member.id}`);
    step("POST/DELETE /api/members (+ 이메일 중복 409)");

    // 14. 존재하지 않는 리소스 → 404
    await api("GET", "/api/projects/__not_found__", undefined, { expect: 404 });
    step("GET /api/projects/[없는 id] → 404");
  } finally {
    // 15. 정리 — 스모크 프로젝트 삭제 후 데모 상태 복원
    await api("DELETE", `/api/projects/${projectId}`).catch(() => {});
    await api("POST", "/api/demo/reset", {}).catch(() => {});
  }
  step("정리 (프로젝트 삭제 + 데모 리셋)");
}

/* ------------------------------------------------------------------ */

let exitCode = 0;
for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, async () => {
    await stopServer();
    process.exit(130);
  });
}

try {
  console.log("PlanFlow 스모크 테스트 시작");
  await startServer();
  await run();
  console.log("SMOKE_OK");
} catch (err) {
  exitCode = 1;
  console.error(`SMOKE_FAIL: ${err instanceof SmokeError ? err.message : err?.stack || err}`);
  if (serverLog.trim()) {
    console.error("\n----- 서버 로그 (마지막 부분) -----");
    console.error(serverLog.slice(-4000));
  }
} finally {
  await stopServer();
}
process.exit(exitCode);
