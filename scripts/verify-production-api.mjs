import fs from "node:fs";
import { parseSummaryResult, MAX_TEXT_LENGTH } from "../lib/meeting-contract.ts";
import { evaluateAgainstExpectation } from "../tests/helpers/evaluate-expectation.ts";
import { CONTROL_EXAMPLE_TEXT, getExpectationById } from "../tests/fixtures/meeting-expectations.ts";
import { MEETING_EXAMPLES } from "../lib/meeting-examples.ts";

const baseUrl = process.env.BASE_URL || "http://127.0.0.1:3100";
const endpoint = `${baseUrl}/api/summarize`;

async function postRaw(body, contentType = "application/json") {
  const started = performance.now();
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": contentType },
    body: typeof body === "string" ? body : JSON.stringify(body)
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, json, elapsedMs: Math.round(performance.now() - started) };
}

const report = { boundaryChecks: [], liveChecks: [] };

const invalidCases = [
  {
    name: "text/plain",
    body: JSON.stringify({ text: "Тест" }),
    ct: "text/plain",
    status: 400,
    code: "INVALID_REQUEST"
  },
  { name: "broken json", body: "{bad", ct: "application/json", status: 400, code: "INVALID_REQUEST" },
  { name: "array body", body: [1], status: 400, code: "INVALID_REQUEST" },
  { name: "missing text", body: {}, status: 400, code: "INVALID_REQUEST" },
  { name: "empty text", body: { text: "" }, status: 400, code: "EMPTY_TEXT" },
  { name: "whitespace text", body: { text: "  \n\t " }, status: 400, code: "EMPTY_TEXT" },
  { name: "too long", body: { text: "а".repeat(MAX_TEXT_LENGTH + 1) }, status: 400, code: "TEXT_TOO_LONG" }
];

for (const c of invalidCases) {
  const r = await postRaw(c.body, c.ct);
  const ok = r.status === c.status && r.json?.error?.code === c.code;
  report.boundaryChecks.push({
    name: c.name,
    status: r.status,
    code: r.json?.error?.code,
    elapsedMs: r.elapsedMs,
    ok
  });
  console.log("boundary", c.name, ok ? "OK" : "FAIL", r.status, r.json?.error?.code);
}

const liveInputs = [
  { id: "control", text: CONTROL_EXAMPLE_TEXT },
  ...MEETING_EXAMPLES.map((e) => ({ id: e.id, text: e.text }))
];

const runs = Number(process.env.RUNS || 1);
for (let run = 1; run <= runs; run++) {
  for (const item of liveInputs) {
    const started = performance.now();
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: item.text })
    });
    const raw = await res.json().catch(() => null);
    const elapsedMs = Math.round(performance.now() - started);
    const parsed = parseSummaryResult(raw);
    const exp = getExpectationById(item.id);
    const evalResult = parsed
      ? evaluateAgainstExpectation(parsed, exp)
      : { ok: false, issues: ["Invalid API contract"] };
    report.liveChecks.push({
      run,
      id: item.id,
      httpStatus: res.status,
      elapsedMs,
      summaryChars: parsed?.summary?.length ?? 0,
      taskCount: parsed?.tasks?.length ?? null,
      deadlines: parsed?.tasks?.map((t) => t.deadline) ?? null,
      assignees: parsed?.tasks?.map((t) => t.assignee) ?? null,
      evalOk: evalResult.ok,
      issues: evalResult.issues,
      result: parsed
    });
    console.log(
      "live",
      "run" + run,
      item.id,
      res.status,
      `${elapsedMs}ms`,
      "evalOk:",
      evalResult.ok,
      evalResult.issues.join("; ")
    );
  }
}

fs.writeFileSync(".artifacts/production-api-verification.json", JSON.stringify(report, null, 2));
const allOk =
  report.boundaryChecks.every((c) => c.ok) &&
  report.liveChecks.every((c) => c.httpStatus === 200 && c.evalOk);
console.log("OVERALL:", allOk ? "PASS" : "FAIL");
process.exit(allOk ? 0 : 1);
