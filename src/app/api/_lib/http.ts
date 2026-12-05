import { NextResponse } from "next/server";

/**
 * API Route Handler 공용 유틸.
 * (`_lib` 폴더는 Next.js 라우팅에서 제외되는 private 폴더)
 *
 * 모든 에러 응답은 SPEC 5절 형식: { "error": "한국어 메시지", "details"?: unknown }
 */

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export const badRequest = (msg: string, details?: unknown) => new HttpError(400, msg, details);
export const notFound = (msg: string) => new HttpError(404, msg);
export const conflict = (msg: string, details?: unknown) => new HttpError(409, msg, details);

export function json<T>(data: T, status = 200) {
  return NextResponse.json(data, { status });
}

export function jsonError(status: number, error: string, details?: unknown) {
  return NextResponse.json(details === undefined ? { error } : { error, details }, { status });
}

/** 요청 본문을 JSON 객체로 읽는다. 본문이 비어 있으면 {} */
export async function readJsonObject(req: Request): Promise<Record<string, unknown>> {
  const text = await req.text();
  if (!text.trim()) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw badRequest("요청 본문이 올바른 JSON 형식이 아닙니다.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw badRequest("요청 본문은 JSON 객체여야 합니다.");
  }
  return parsed as Record<string, unknown>;
}

/** Next.js 15+ 동적 라우트 params (Promise) */
export type IdParams = { params: Promise<{ id: string }> };

type Handler<C> = (req: Request, ctx: C) => Promise<Response>;

/** 핸들러를 감싸 HttpError / Prisma 에러를 JSON 에러 응답으로 변환한다. */
export function handle<C = unknown>(fn: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    try {
      return await fn(req, ctx);
    } catch (err) {
      if (err instanceof HttpError) return jsonError(err.status, err.message, err.details);
      const code = (err as { code?: unknown } | null)?.code;
      if (code === "P2025") return jsonError(404, "요청한 데이터를 찾을 수 없습니다.");
      if (code === "P2002") return jsonError(409, "이미 존재하는 값입니다. (중복)");
      if (code === "P2003") return jsonError(400, "연결된 데이터(외래 키)가 올바르지 않습니다.");
      console.error("[api] 처리되지 않은 오류:", err);
      return jsonError(500, "서버 내부 오류가 발생했습니다.");
    }
  };
}

/* ------------------------------------------------------------------ */
/* 입력 검증 헬퍼                                                       */
/* ------------------------------------------------------------------ */

export function requireString(body: Record<string, unknown>, key: string, label: string, max = 5000): string {
  const v = body[key];
  if (typeof v !== "string" || !v.trim()) throw badRequest(`${label}을(를) 입력해 주세요.`);
  if (v.length > max) throw badRequest(`${label}이(가) 너무 깁니다. (최대 ${max}자)`);
  return v.trim();
}

export function optionalString(body: Record<string, unknown>, key: string, label: string, max = 5000): string | undefined {
  const v = body[key];
  if (v === undefined || v === null) return undefined;
  if (typeof v !== "string") throw badRequest(`${label}은(는) 문자열이어야 합니다.`);
  if (v.length > max) throw badRequest(`${label}이(가) 너무 깁니다. (최대 ${max}자)`);
  return v.trim();
}

export function optionalNumber(
  body: Record<string, unknown>,
  key: string,
  label: string,
  { min = 0, max = 10000 }: { min?: number; max?: number } = {},
): number | undefined {
  const v = body[key];
  if (v === undefined || v === null || v === "") return undefined;
  const n = typeof v === "string" ? Number(v) : v;
  if (typeof n !== "number" || !Number.isFinite(n)) throw badRequest(`${label}은(는) 숫자여야 합니다.`);
  if (n < min || n > max) throw badRequest(`${label}은(는) ${min} ~ ${max} 사이여야 합니다.`);
  return n;
}

export function optionalBoolean(body: Record<string, unknown>, key: string, label: string): boolean | undefined {
  const v = body[key];
  if (v === undefined || v === null) return undefined;
  if (typeof v !== "boolean") throw badRequest(`${label}은(는) true/false 여야 합니다.`);
  return v;
}

export function optionalStringArray(body: Record<string, unknown>, key: string, label: string): string[] | undefined {
  const v = body[key];
  if (v === undefined || v === null) return undefined;
  if (!Array.isArray(v) || v.some((x) => typeof x !== "string")) {
    throw badRequest(`${label}은(는) 문자열 배열이어야 합니다.`);
  }
  return Array.from(new Set((v as string[]).map((x) => x.trim()).filter(Boolean)));
}

export function optionalEnum<T extends string>(
  body: Record<string, unknown>,
  key: string,
  label: string,
  values: readonly T[],
): T | undefined {
  const v = body[key];
  if (v === undefined || v === null) return undefined;
  if (typeof v !== "string" || !(values as readonly string[]).includes(v)) {
    throw badRequest(`${label} 값이 올바르지 않습니다. (허용: ${values.join(", ")})`);
  }
  return v as T;
}
