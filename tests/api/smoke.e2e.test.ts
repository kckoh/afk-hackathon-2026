import { describe, expect, it } from "vitest";

/**
 * 실행 중인 서버에 대한 API E2E 골격.
 * 기본 `npx vitest run` 에서는 건너뛰고, 서버를 띄운 뒤 아래처럼 실행한다.
 *   SMOKE_BASE_URL=http://localhost:3000 npx vitest run tests/api
 * 전체 시나리오 검증은 scripts/smoke.mjs 가 담당한다.
 */
const BASE = process.env.SMOKE_BASE_URL?.replace(/\/$/, "");

describe.skipIf(!BASE)("API E2E (SMOKE_BASE_URL 필요)", () => {
  it("GET /api/status 가 Gemini 설정 여부를 boolean 으로 반환한다", async () => {
    const res = await fetch(`${BASE}/api/status`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(typeof body.geminiConfigured).toBe("boolean");
    expect(JSON.stringify(body)).not.toContain(process.env.GEMINI_API_KEY || "__no_key__");
  });

  it("GET /api/members 가 팀원 목록과 기존 워크로드를 반환한다", async () => {
    const res = await fetch(`${BASE}/api/members`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.members)).toBe(true);
    expect(typeof body.existingActiveHours).toBe("object");
  });

  it("존재하지 않는 프로젝트는 한국어 에러와 404", async () => {
    const res = await fetch(`${BASE}/api/projects/__not_found__`);
    expect(res.status).toBe(404);
    expect(typeof (await res.json()).error).toBe("string");
  });
});
