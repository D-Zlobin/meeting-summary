import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/summarize/route";
import { GENERIC_ERROR_MESSAGE, MAX_TEXT_LENGTH } from "@/lib/meeting-contract";
import { LLM_TIMEOUT_MS } from "@/lib/server/summarize";

const TEST_KEY = "sk-test-secret-key-for-unit-tests";
const SECRET_TRANSCRIPT = "КонфиденциальныйСекретВстречи: Аня подготовит макет.";
const RAW_MODEL_OUTPUT = '{"summary":"Итог","tasks":[],"extra_secret":"hidden"}';

function postRequest(body: unknown, headers?: Record<string, string>) {
  return new Request("http://localhost/api/summarize", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body)
  });
}

function mockFetchReturningModelContent(content: unknown, status = 200) {
  return vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => {
    return new Response(JSON.stringify({ choices: [{ message: { content } }] }), {
      status,
      headers: { "Content-Type": "application/json" }
    });
  });
}

describe("POST /api/summarize", () => {
  let warnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    process.env.POLZA_API_KEY = TEST_KEY;
    warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("отклоняет неправильный Content-Type без вызова модели", async () => {
    const fetchMock = mockFetchReturningModelContent("{}");
    vi.stubGlobal("fetch", fetchMock);
    const response = await POST(postRequest({ text: "Текст встречи" }, { "Content-Type": "text/plain" }));
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe("INVALID_REQUEST");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("отклоняет битый JSON, массив, отсутствующее или нестроковое поле text", async () => {
    const fetchMock = mockFetchReturningModelContent("{}");
    vi.stubGlobal("fetch", fetchMock);
    for (const body of [
      "{broken",
      "[]",
      "null",
      '"text"',
      "123",
      JSON.stringify({}),
      JSON.stringify({ text: 5 }),
      JSON.stringify({ text: null })
    ]) {
      const response = await POST(postRequest(body));
      expect(response.status).toBe(400);
      expect((await response.json()).error.code).toBe("INVALID_REQUEST");
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("отклоняет пустой, пробельный и длинный текст без обращения к модели", async () => {
    const fetchMock = mockFetchReturningModelContent("{}");
    vi.stubGlobal("fetch", fetchMock);
    for (const text of ["", "   \n\t"]) {
      const response = await POST(postRequest({ text }));
      expect(response.status).toBe(400);
      expect((await response.json()).error.code).toBe("EMPTY_TEXT");
    }
    const longResponse = await POST(postRequest({ text: "а".repeat(MAX_TEXT_LENGTH + 1) }));
    expect(longResponse.status).toBe(400);
    expect((await longResponse.json()).error.code).toBe("TEXT_TOO_LONG");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("принимает ровно 50 000 символов после trim и вызывает модель один раз с правильным запросом", async () => {
    const transcript = "  \n" + "б".repeat(MAX_TEXT_LENGTH) + "\t ";
    const trimmed = transcript.trim();
    expect(trimmed.length).toBe(50_000);
    const fetchMock = mockFetchReturningModelContent(
      JSON.stringify({ summary: "Короткое резюме", tasks: [] })
    );
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(postRequest({ text: transcript }));
    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://polza.ai/api/v1/chat/completions");
    expect(init?.method).toBe("POST");
    expect((init?.headers as Record<string, string>).Authorization).toBe(`Bearer ${TEST_KEY}`);

    const sent = JSON.parse(String(init?.body));
    expect(sent.model).toBe("deepseek/deepseek-v4-pro");
    expect(sent.reasoning).toEqual({ effort: "none" });
    expect(sent.response_format.type).toBe("json_schema");
    expect(sent.response_format.json_schema.strict).toBe(true);
    const schema = sent.response_format.json_schema.schema;
    expect(schema.additionalProperties).toBe(false);
    expect(schema.properties.tasks.items.additionalProperties).toBe(false);
    expect(schema.properties.tasks.items.properties.assignee.type).toEqual(["string", "null"]);
    expect(schema.properties.tasks.items.properties.deadline.type).toEqual(["string", "null"]);

    const spec = readFileSync("docs/spec/specification.md", "utf8");
    const specPrompt = spec.match(/### 7\.3\. Системный промпт\s+```text\n([\s\S]*?)\n```/)?.[1];
    expect(sent.messages[0]).toEqual({ role: "system", content: specPrompt });
    expect(sent.messages[1]).toEqual({
      role: "user",
      content: `<meeting_transcript>\n${trimmed}\n</meeting_transcript>`
    });
    expect(sent.messages).toHaveLength(2);
  });

  it("возвращает только санитизированные поля контракта", async () => {
    const fetchMock = mockFetchReturningModelContent(RAW_MODEL_OUTPUT);
    vi.stubGlobal("fetch", fetchMock);
    const response = await POST(postRequest({ text: SECRET_TRANSCRIPT }));
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json).toEqual({ summary: "Итог", tasks: [] });
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("не подставляет эталонные результаты для встроенных примеров и не содержит их в коде маршрута", async () => {
    const routeSource = readFileSync("app/api/summarize/route.ts", "utf8");
    expect(routeSource).not.toContain("meeting-examples");
    expect(routeSource).not.toContain("fixtures");
    expect(routeSource).not.toContain("mock/");

    const customSummary = "Уникальный ответ модели из теста";
    const fetchMock = mockFetchReturningModelContent(JSON.stringify({ summary: customSummary, tasks: [] }));
    vi.stubGlobal("fetch", fetchMock);
    const { MEETING_EXAMPLES } = await import("@/lib/meeting-examples");
    const response = await POST(postRequest({ text: MEETING_EXAMPLES[0].text }));
    expect(response.status).toBe(200);
    expect((await response.json()).summary).toBe(customSummary);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("возвращает 502 LLM_ERROR на невалидный JSON модели, неверную схему и отказ провайдера", async () => {
    for (const content of [
      "не json вообще",
      '{"summary":""}',
      '{"summary":"Ок","tasks":[{"title":"Действие","assignee":"Аня"}]}',
      '{"summary":"Ок","tasks":[{"title":"","assignee":null,"deadline":null}]}'
    ]) {
      const fetchMock = mockFetchReturningModelContent(content);
      vi.stubGlobal("fetch", fetchMock);
      const response = await POST(postRequest({ text: SECRET_TRANSCRIPT }));
      expect(response.status).toBe(502);
      const json = await response.json();
      expect(json.error.code).toBe("LLM_ERROR");
      expect(json.error.message).toBe(GENERIC_ERROR_MESSAGE);
      expect(JSON.stringify(json)).not.toContain(content);
    }

    const errorFetch = vi.fn(
      async () => new Response('{"error":"raw provider secret body"}', { status: 429 })
    );
    vi.stubGlobal("fetch", errorFetch);
    const response = await POST(postRequest({ text: SECRET_TRANSCRIPT }));
    expect(response.status).toBe(502);
    expect((await response.json()).error.code).toBe("LLM_ERROR");

    const logged = JSON.stringify(warnSpy.mock.calls);
    expect(logged).not.toContain(SECRET_TRANSCRIPT);
    expect(logged).not.toContain(TEST_KEY);
    expect(logged).not.toContain("raw provider secret body");
    const parsedLogs = (warnSpy.mock.calls as unknown[][]).map(
      (call) => JSON.parse(String(call[0])) as { providerStatus?: number | null; code?: string }
    );
    expect(parsedLogs.some((entry) => entry.providerStatus === 429 && entry.code === "LLM_ERROR")).toBe(true);
  });

  it("возвращает 502 LLM_ERROR при битом конверте провайдера и 500 INTERNAL_ERROR без ключа", async () => {
    const badEnvelope = vi.fn(async () => new Response("not-json-envelope", { status: 200 }));
    vi.stubGlobal("fetch", badEnvelope);
    const r1 = await POST(postRequest({ text: "Текст встречи" }));
    expect(r1.status).toBe(502);

    delete process.env.POLZA_API_KEY;
    const noKeyFetch = mockFetchReturningModelContent("{}");
    vi.stubGlobal("fetch", noKeyFetch);
    const r2 = await POST(postRequest({ text: "Текст встречи" }));
    expect(r2.status).toBe(500);
    expect((await r2.json()).error.code).toBe("INTERNAL_ERROR");
    expect(noKeyFetch).not.toHaveBeenCalled();
  });

  it("при таймауте отменяет запрос и возвращает 504 LLM_TIMEOUT", async () => {
    vi.useFakeTimers();
    let observedSignal: AbortSignal | undefined;
    const hangingFetch = vi.fn((_url: RequestInfo | URL, init?: RequestInit) => {
      observedSignal = init?.signal ?? undefined;
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          const err = new Error("aborted");
          err.name = "AbortError";
          reject(err);
        });
      });
    });
    vi.stubGlobal("fetch", hangingFetch);

    const pending = POST(postRequest({ text: "Текст встречи для таймаута" }));
    await vi.advanceTimersByTimeAsync(LLM_TIMEOUT_MS);
    const response = await pending;
    vi.useRealTimers();

    expect(response.status).toBe(504);
    const json = await response.json();
    expect(json.error.code).toBe("LLM_TIMEOUT");
    expect(json.error.message).toBe(GENERIC_ERROR_MESSAGE);
    expect(observedSignal?.aborted).toBe(true);
    expect(hangingFetch).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(warnSpy.mock.calls)).not.toContain("Текст встречи для таймаута");
  });
});
