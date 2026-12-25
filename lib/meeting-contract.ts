export const MAX_TEXT_LENGTH = 50_000;

export const GENERIC_ERROR_MESSAGE = "Не удалось обработать встречу. Попробуйте ещё раз";
export const EMPTY_TEXT_MESSAGE = "Введите текст встречи";

export function formatLimit(value: number): string {
  return value.toLocaleString("ru-RU");
}

export function textTooLongMessage(maxLength: number = MAX_TEXT_LENGTH): string {
  return `Сократите текст до ${formatLimit(maxLength)} символов`;
}

export interface MeetingTask {
  title: string;
  assignee: string | null;
  deadline: string | null;
}

export interface SummaryResult {
  summary: string;
  tasks: MeetingTask[];
}

export interface SummarizeRequest {
  text: string;
}

export type ApiErrorCode =
  "EMPTY_TEXT" | "TEXT_TOO_LONG" | "INVALID_REQUEST" | "LLM_TIMEOUT" | "LLM_ERROR" | "INTERNAL_ERROR";

export interface ApiErrorBody {
  error: {
    code: ApiErrorCode;
    message: string;
  };
}

export type MeetingTextValidation =
  | { valid: true; text: string }
  | {
      valid: false;
      code: "INVALID_REQUEST" | "EMPTY_TEXT" | "TEXT_TOO_LONG";
      message: string;
    };

export function normalizeMeetingText(text: string): string {
  return text.trim();
}

export function validateMeetingText(value: unknown): MeetingTextValidation {
  if (typeof value !== "string") {
    return { valid: false, code: "INVALID_REQUEST", message: "Некорректный запрос" };
  }

  const text = normalizeMeetingText(value);
  if (!text) {
    return { valid: false, code: "EMPTY_TEXT", message: EMPTY_TEXT_MESSAGE };
  }

  if (text.length > MAX_TEXT_LENGTH) {
    return { valid: false, code: "TEXT_TOO_LONG", message: textTooLongMessage() };
  }

  return { valid: true, text };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseNullableLabel(value: unknown): string | null | undefined {
  if (value === null) return null;
  if (typeof value === "string" && value.trim().length > 0) return value.trim();
  return undefined;
}

export function parseSummaryResult(value: unknown): SummaryResult | null {
  if (!isRecord(value) || typeof value.summary !== "string" || !Array.isArray(value.tasks)) {
    return null;
  }

  const summary = value.summary.trim();
  if (!summary) return null;

  const tasks: MeetingTask[] = [];
  for (const item of value.tasks) {
    if (!isRecord(item) || typeof item.title !== "string" || !item.title.trim()) return null;
    const assignee = parseNullableLabel(item.assignee);
    const deadline = parseNullableLabel(item.deadline);
    if (assignee === undefined || deadline === undefined) return null;

    tasks.push({ title: item.title.trim(), assignee, deadline });
  }

  return { summary, tasks };
}

export function getInputValidationMessage(trimmedLength: number): string | null {
  if (trimmedLength === 0) return EMPTY_TEXT_MESSAGE;
  if (trimmedLength > MAX_TEXT_LENGTH) return textTooLongMessage();
  return null;
}
