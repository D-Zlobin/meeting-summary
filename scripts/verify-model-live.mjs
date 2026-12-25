import { evaluateAgainstExpectation } from "../tests/helpers/evaluate-expectation.ts";
import { CONTROL_EXAMPLE_TEXT, getExpectationById } from "../tests/fixtures/meeting-expectations.ts";
import { examples as mockExamples } from "../mock/examples.js";
import { SYSTEM_PROMPT, SUMMARY_RESPONSE_FORMAT } from "../lib/server/polza.ts";

export async function callPolza({ userText, timeoutMs = 120_000, model = "deepseek/deepseek-v4-pro" }) {
  const controller = new AbortController();
  const started = performance.now();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch("https://polza.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.POLZA_API_KEY}`
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        max_tokens: 4096,
        reasoning: { effort: "none" },
        response_format: SUMMARY_RESPONSE_FORMAT,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: `<meeting_transcript>\n${userText}\n</meeting_transcript>` }
        ]
      }),
      signal: controller.signal
    });
    const elapsedMs = Math.round(performance.now() - started);
    const rawText = await res.text();
    let body;
    try {
      body = JSON.parse(rawText);
    } catch {
      body = null;
    }
    return { httpStatus: res.status, elapsedMs, body };
  } catch (err) {
    return {
      httpStatus: 0,
      elapsedMs: Math.round(performance.now() - started),
      errorName: err.name,
      errorCode: err.cause?.code ?? null
    };
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  const mode = process.argv[2] || "main";
  const results = [];
  if (mode === "main") {
    const cases = [
      { id: "control", text: CONTROL_EXAMPLE_TEXT },
      ...mockExamples.map((e) => ({ id: e.id, text: e.text }))
    ];
    for (const c of cases) {
      const r = await callPolza({ userText: c.text });
      const content = r.body?.choices?.[0]?.message?.content;
      let parsed = null;
      try {
        parsed = content ? JSON.parse(content) : null;
      } catch {}
      const exp = getExpectationById(c.id);
      const evalReport = parsed
        ? evaluateAgainstExpectation(parsed, exp)
        : { ok: false, issues: ["unparsable"] };
      const item = {
        id: c.id,
        httpStatus: r.httpStatus,
        elapsedMs: r.elapsedMs,
        model: r.body?.model ?? null,
        finishReason: r.body?.choices?.[0]?.finish_reason ?? null,
        usage: r.body?.usage
          ? {
              prompt_tokens: r.body.usage.prompt_tokens,
              completion_tokens: r.body.usage.completion_tokens,
              total_tokens: r.body.usage.total_tokens,
              cost_rub: r.body.usage.cost_rub
            }
          : null,
        parsedOk: parsed !== null,
        summaryChars: parsed?.summary?.length ?? null,
        taskCount: Array.isArray(parsed?.tasks) ? parsed.tasks.length : null,
        parsedResult: parsed,
        evalOk: evalReport.ok,
        evalIssues: evalReport.issues
      };
      results.push(item);
      console.log(JSON.stringify({ ...item, parsedResult: undefined }, null, 2));
      if (parsed)
        console.log(
          "summary preview:",
          parsed.summary.slice(0, 300),
          "\ntasks:",
          JSON.stringify(parsed.tasks.map((t) => [t.title, t.assignee, t.deadline]))
        );
    }
    fs.writeFileSync(".artifacts/part-a-main.json", JSON.stringify(results, null, 2));
  } else if (mode === "limits") {
    // 50 000 chars practical input: realistic transcript assembled from approved examples
    const base = mockExamples.map((e) => e.text).join("\n\n");
    const text50k = base.repeat(Math.ceil(50_000 / base.length)).slice(0, 50_000);
    console.log("50k input length:", text50k.trim().length);
    const r50k = await callPolza({ userText: text50k });
    const c50k = r50k.body?.choices?.[0]?.message?.content;
    let p50k = null;
    try {
      p50k = c50k ? JSON.parse(c50k) : null;
    } catch {}
    console.log(
      "50k result:",
      JSON.stringify({
        httpStatus: r50k.httpStatus,
        elapsedMs: r50k.elapsedMs,
        finishReason: r50k.body?.choices?.[0]?.finish_reason,
        usage: r50k.body?.usage,
        parsed: Boolean(p50k),
        tasks: p50k?.tasks?.length,
        summaryChars: p50k?.summary?.length
      })
    );
    fs.writeFileSync(
      ".artifacts/part-a-50k.json",
      JSON.stringify(
        {
          httpStatus: r50k.httpStatus,
          elapsedMs: r50k.elapsedMs,
          usage: r50k.body?.usage,
          finishReason: r50k.body?.choices?.[0]?.finish_reason,
          summaryChars: p50k?.summary?.length,
          taskCount: p50k?.tasks?.length
        },
        null,
        2
      )
    );

    // Provider refusal: invalid model id
    const rErr = await callPolza({
      userText: "Тестовая реплика.",
      model: "deepseek/nonexistent-model-verification"
    });
    console.log(
      "provider error:",
      JSON.stringify({
        httpStatus: rErr.httpStatus,
        elapsedMs: rErr.elapsedMs,
        errorCode: rErr.body?.error?.code ?? null,
        errorType: rErr.body?.error?.type ?? null,
        messagePreview: String(rErr.body?.error?.message ?? "").slice(0, 140)
      })
    );

    // Timeout via short budget on full example
    const rTimeout = await callPolza({ userText: mockExamples[0].text, timeoutMs: 120 });
    console.log("timeout abort:", JSON.stringify(rTimeout));
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    console.error("FATAL", e.message);
    process.exit(1);
  });
}
