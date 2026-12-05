import { describe, expect, it } from "vitest";
import { conflict, handle, readJsonObject } from "../../src/app/api/_lib/http";

/** src/app/api/_lib/http.ts — API 공용 에러 처리 (DB 없이 실행 가능) */
describe("readJsonObject", () => {
  it("빈 본문은 {} 로 읽는다", async () => {
    await expect(readJsonObject(new Request("http://x", { method: "POST", body: "" }))).resolves.toEqual({});
  });

  it("JSON 이 아니면 400 HttpError", async () => {
    await expect(readJsonObject(new Request("http://x", { method: "POST", body: "{oops" }))).rejects.toMatchObject({
      status: 400,
    });
  });
});

describe("handle", () => {
  it("HttpError 를 { error } JSON 응답으로 바꾼다", async () => {
    const route = handle(async () => {
      throw conflict("순환 의존성이 발생합니다.");
    });
    const res = await route(new Request("http://x"), {});
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "순환 의존성이 발생합니다." });
  });

  it("Prisma P2025(레코드 없음)는 404 로 매핑한다", async () => {
    const route = handle(async () => {
      throw Object.assign(new Error("not found"), { code: "P2025" });
    });
    expect((await route(new Request("http://x"), {})).status).toBe(404);
  });
});
