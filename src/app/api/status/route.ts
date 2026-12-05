import { handle, json } from "../_lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * GET /api/status → { geminiConfigured, model, mode }
 * 키 값 자체는 절대 응답에 포함하지 않고 설정 여부만 알려준다.
 */
export const GET = handle(async () => {
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
  return json({
    geminiConfigured,
    model,
    mode: geminiConfigured ? "GEMINI" : "FALLBACK",
  });
});
