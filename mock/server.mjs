import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { examples, MAX_TEXT_LENGTH } from "./examples.js";

const root = dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 3000);
const configuredDelay = Number(process.env.MOCK_DELAY_MS);
const delay = Number.isFinite(configuredDelay) && configuredDelay >= 0 ? configuredDelay : 900;
const maxRequestBytes = 1_000_000;
const staticFiles = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/index.html", ["index.html", "text/html; charset=utf-8"]],
  ["/styles.css", ["styles.css", "text/css; charset=utf-8"]],
  ["/app.js", ["app.js", "text/javascript; charset=utf-8"]],
  ["/examples.js", ["examples.js", "text/javascript; charset=utf-8"]]
]);

function sendJson(response, status, payload) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  response.end(JSON.stringify(payload));
}

function sendError(response, status, code, message) {
  sendJson(response, status, { error: { code, message } });
}

function wait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function readJson(request) {
  let size = 0;
  const chunks = [];

  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxRequestBytes) {
      throw new Error("REQUEST_TOO_LARGE");
    }
    chunks.push(chunk);
  }

  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function getMockResult(text) {
  const example = examples.find((item) => item.text.trim() === text);
  if (example) return example.result;

  if (text.includes("Аня подготовит макет") && text.includes("Борис проверит форму")) {
    return {
      summary: "Команда договорилась выпустить первую версию в пятницу.",
      tasks: [
        { title: "Подготовить макет", assignee: "Аня", deadline: null },
        { title: "Проверить форму", assignee: "Борис", deadline: null }
      ]
    };
  }

  return {
    summary: "Мок получил расшифровку встречи. Для демонстрации содержательного результата выберите один из встроенных примеров.",
    tasks: []
  };
}

async function handleSummarize(request, response) {
  if (request.headers["content-type"]?.split(";")[0].trim() !== "application/json") {
    sendError(response, 400, "INVALID_REQUEST", "Некорректный запрос");
    return;
  }

  let body;
  try {
    body = await readJson(request);
  } catch {
    sendError(response, 400, "INVALID_REQUEST", "Некорректный запрос");
    return;
  }

  if (!body || Array.isArray(body) || typeof body.text !== "string") {
    sendError(response, 400, "INVALID_REQUEST", "Некорректный запрос");
    return;
  }

  const text = body.text.trim();
  if (!text) {
    sendError(response, 400, "EMPTY_TEXT", "Введите текст встречи");
    return;
  }
  if (text.length > MAX_TEXT_LENGTH) {
    sendError(response, 400, "TEXT_TOO_LONG", `Текст превышает лимит в ${MAX_TEXT_LENGTH.toLocaleString("ru-RU")} символов`);
    return;
  }

  await wait(delay);

  if (text.includes("[таймаут]")) {
    sendError(response, 504, "LLM_TIMEOUT", "Не удалось обработать встречу. Попробуйте ещё раз");
    return;
  }
  if (text.includes("[ошибка]") || text.includes("[неверный-json]")) {
    sendError(response, 502, "LLM_ERROR", "Не удалось обработать встречу. Попробуйте ещё раз");
    return;
  }

  sendJson(response, 200, getMockResult(text));
}

async function serveStatic(request, response, pathname) {
  const file = staticFiles.get(pathname);
  if (!file || (request.method !== "GET" && request.method !== "HEAD")) {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Страница не найдена");
    return;
  }

  try {
    const [filename, contentType] = file;
    const content = await readFile(join(root, filename));
    response.writeHead(200, {
      "Content-Type": contentType,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    });
    response.end(request.method === "HEAD" ? undefined : content);
  } catch {
    response.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Не удалось загрузить мок");
  }
}

const server = createServer(async (request, response) => {
  let pathname;
  try {
    pathname = new URL(request.url, "http://localhost").pathname;
  } catch {
    sendError(response, 400, "INVALID_REQUEST", "Некорректный запрос");
    return;
  }

  if (pathname === "/api/summarize") {
    if (request.method !== "POST") {
      response.setHeader("Allow", "POST");
      sendError(response, 405, "INVALID_REQUEST", "Некорректный запрос");
      return;
    }

    try {
      await handleSummarize(request, response);
    } catch (error) {
      console.error("Mock API error:", error.message);
      if (!response.headersSent) {
        sendError(response, 500, "INTERNAL_ERROR", "Не удалось обработать встречу. Попробуйте ещё раз");
      }
    }
    return;
  }

  await serveStatic(request, response, pathname);
});

server.listen(port, () => {
  console.log(`Mock UI: http://localhost:${port}`);
});
