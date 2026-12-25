import { NextResponse } from "next/server";
import {
  GENERIC_ERROR_MESSAGE,
  MAX_TEXT_LENGTH,
  formatLimit,
  validateMeetingText,
  type ApiErrorCode
} from "@/lib/meeting-contract";
import {
  SummarizeConfigError,
  SummarizeProviderError,
  SummarizeTimeoutError,
  summarizeMeetingText
} from "@/lib/server/summarize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_BODY_BYTES = 1_000_000;

function jsonError(status: number, code: ApiErrorCode, message: string) {
  return NextResponse.json(
    { error: { code, message } },
    { status, headers: { "Cache-Control": "no-store" } }
  );
}

function logSafeFailure(
  event: string,
  details: { code: ApiErrorCode; providerStatus?: number | null; errorClass: string }
) {
  console.warn(
    JSON.stringify({
      event,
      code: details.code,
      providerStatus: details.providerStatus ?? null,
      errorClass: details.errorClass
    })
  );
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function POST(request: Request) {
  const contentType = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (contentType !== "application/json") {
    return jsonError(400, "INVALID_REQUEST", "Некорректный запрос");
  }

  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return jsonError(400, "INVALID_REQUEST", "Некорректный запрос");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_REQUEST", "Некорректный запрос");
  }

  if (!isPlainObject(body)) {
    return jsonError(400, "INVALID_REQUEST", "Некорректный запрос");
  }

  const validation = validateMeetingText(body.text);
  if (!validation.valid) {
    return jsonError(
      400,
      validation.code,
      validation.code === "TEXT_TOO_LONG"
        ? `Текст превышает лимит в ${formatLimit(MAX_TEXT_LENGTH)} символов`
        : validation.message
    );
  }

  try {
    const result = await summarizeMeetingText(validation.text, { signal: request.signal });
    return NextResponse.json(result, {
      status: 200,
      headers: { "Cache-Control": "no-store" }
    });
  } catch (error) {
    if (error instanceof SummarizeTimeoutError) {
      logSafeFailure("summarize_failed", { code: "LLM_TIMEOUT", errorClass: error.name });
      return jsonError(504, "LLM_TIMEOUT", GENERIC_ERROR_MESSAGE);
    }
    if (error instanceof SummarizeProviderError) {
      logSafeFailure("summarize_failed", {
        code: "LLM_ERROR",
        providerStatus: error.providerStatus,
        errorClass: error.name
      });
      return jsonError(502, "LLM_ERROR", GENERIC_ERROR_MESSAGE);
    }
    if (error instanceof SummarizeConfigError) {
      logSafeFailure("summarize_failed", { code: "INTERNAL_ERROR", errorClass: error.name });
      return jsonError(500, "INTERNAL_ERROR", GENERIC_ERROR_MESSAGE);
    }
    logSafeFailure("summarize_failed", { code: "INTERNAL_ERROR", errorClass: "UnknownError" });
    return jsonError(500, "INTERNAL_ERROR", GENERIC_ERROR_MESSAGE);
  }
}
