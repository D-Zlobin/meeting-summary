import { describe, expect, it } from "vitest";
import { MAX_TEXT_LENGTH, parseSummaryResult, validateMeetingText } from "@/lib/meeting-contract";

describe("validateMeetingText", () => {
  it("принимает корректный текст и обрезает пробелы по краям", () => {
    const result = validateMeetingText("  Алина: Привет  \n");
    expect(result).toEqual({ valid: true, text: "Алина: Привет" });
  });

  it("отклоняет нестроковые значения как INVALID_REQUEST", () => {
    for (const value of [undefined, null, 42, {}, [], { text: "x" }]) {
      const result = validateMeetingText(value);
      expect(result.valid).toBe(false);
      if (!result.valid) expect(result.code).toBe("INVALID_REQUEST");
    }
  });

  it("отклоняет пустой и пробельный текст как EMPTY_TEXT", () => {
    for (const value of ["", "   ", "\n\t \r\n"]) {
      const result = validateMeetingText(value);
      expect(result.valid).toBe(false);
      if (!result.valid) expect(result.code).toBe("EMPTY_TEXT");
    }
  });

  it("проверяет лимит по длине после trim: 50000 допускается, 50001 отклоняется", () => {
    const exact = validateMeetingText(`  \n${"а".repeat(MAX_TEXT_LENGTH)}\t `);
    expect(exact.valid).toBe(true);
    if (exact.valid) expect(exact.text.length).toBe(50_000);

    const over = validateMeetingText(`${"а".repeat(MAX_TEXT_LENGTH + 1)}\n`);
    expect(over.valid).toBe(false);
    if (!over.valid) {
      expect(over.code).toBe("TEXT_TOO_LONG");
      expect(over.message).toContain("50");
      expect(over.message.replace(/\D/g, "")).toBe("50000");
    }
  });
});

describe("parseSummaryResult", () => {
  it("принимает валидный результат с задачами и без задач", () => {
    expect(parseSummaryResult({ summary: "Итог встречи", tasks: [] })).toEqual({
      summary: "Итог встречи",
      tasks: []
    });
    expect(
      parseSummaryResult({
        summary: "Итог",
        tasks: [
          { title: "Сделать макет", assignee: "Аня", deadline: "к четвергу" },
          { title: "Проверить форму", assignee: "Борис", deadline: null },
          { title: "Собрать примеры", assignee: null, deadline: null }
        ]
      })
    ).toEqual({
      summary: "Итог",
      tasks: [
        { title: "Сделать макет", assignee: "Аня", deadline: "к четвергу" },
        { title: "Проверить форму", assignee: "Борис", deadline: null },
        { title: "Собрать примеры", assignee: null, deadline: null }
      ]
    });
  });

  it("удаляет дополнительные поля на верхнем уровне и в задачах", () => {
    const parsed = parseSummaryResult({
      summary: "Итог",
      tasks: [{ title: "Действие", assignee: null, deadline: null, priority: "high" }],
      model: "deepseek",
      usage: { tokens: 100 }
    });
    expect(parsed).not.toBeNull();
    expect(Object.keys(parsed ?? {})).toEqual(["summary", "tasks"]);
    expect(Object.keys(parsed?.tasks[0] ?? {})).toEqual(["title", "assignee", "deadline"]);
  });

  it("отклоняет пустые строки, неверные типы и повреждённые задачи", () => {
    const invalidValues: unknown[] = [
      null,
      "строка",
      [],
      { summary: "", tasks: [] },
      { summary: "   ", tasks: [] },
      { summary: 1, tasks: [] },
      { summary: "Итог" },
      { summary: "Итог", tasks: "нет" },
      { summary: "Итог", tasks: [null] },
      { summary: "Итог", tasks: [{ title: " ", assignee: null, deadline: null }] },
      { summary: "Итог", tasks: [{ title: "Действие", assignee: "", deadline: null }] },
      { summary: "Итог", tasks: [{ title: "Действие", assignee: null, deadline: "  " }] },
      { summary: "Итог", tasks: [{ title: "Действие", assignee: 5, deadline: null }] },
      { summary: "Итог", tasks: [{ title: "Действие", assignee: null }] },
      { summary: "Итог", tasks: [{ title: "Действие" }] }
    ];
    for (const value of invalidValues) {
      expect(parseSummaryResult(value), JSON.stringify(value)).toBeNull();
    }
  });
});
