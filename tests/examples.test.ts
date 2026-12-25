import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MEETING_EXAMPLES } from "@/lib/meeting-examples";
import { examples as mockExamples } from "../mock/examples.js";
import {
  CONTROL_EXAMPLE_ID,
  CONTROL_EXAMPLE_TEXT,
  MEETING_EXPECTATIONS,
  getExpectationById
} from "./fixtures/meeting-expectations";
import { evaluateAgainstExpectation } from "./helpers/evaluate-expectation";

const EXPECTED_META = {
  release: { speakers: ["Алина", "Максим", "Ольга"], words: 1012 },
  research: { speakers: ["Ника", "Тимур", "Вера"], words: 1169 },
  mixed: { speakers: ["Ирина", "Лев", "Софья"], words: 1043 }
} as const;

describe("публичные примеры", () => {
  it("содержит ровно три утверждённых примера с идентификаторами мока", () => {
    expect(MEETING_EXAMPLES.map((item) => item.id)).toEqual(mockExamples.map((item) => item.id));
  });

  it("побайтово совпадает с текстами mock/examples.js", () => {
    for (const example of MEETING_EXAMPLES) {
      const source = mockExamples.find((item) => item.id === example.id);
      expect(source).toBeDefined();
      expect(example.text).toBe(source?.text);
      expect(Buffer.byteLength(example.text, "utf8")).toBe(Buffer.byteLength(source?.text ?? "", "utf8"));
      expect(example.tag).toBe(source?.tag);
      expect(example.title).toBe(source?.title);
      expect(example.description).toBe(source?.description);
    }
  });

  it("сохраняет ожидаемый объём слов и ровно трёх участников в каждом примере", () => {
    for (const example of MEETING_EXAMPLES) {
      const meta = EXPECTED_META[example.id as keyof typeof EXPECTED_META];
      expect(example.text.trim().split(/\s+/).length).toBe(meta.words);
      const speakers = [...example.text.matchAll(/^([А-ЯЁ][а-яё]+):/gm)].map((m) => m[1]);
      expect([...new Set(speakers)].sort()).toEqual([...meta.speakers].sort());
    }
  });

  it("не содержит эталонных разборов и серверных зависимостей в публичном модуле", () => {
    const source = readFileSync(new URL("../lib/meeting-examples.ts", import.meta.url), "utf8");
    expect(source).not.toMatch(/\bresult\b/);
    expect(source).not.toContain("lib/server");
    expect(source).not.toContain("fixtures");
    for (const example of MEETING_EXAMPLES) {
      const record = example as unknown as Record<string, unknown>;
      expect(record).not.toHaveProperty("result");
      for (const mock of mockExamples) {
        expect(source).not.toContain(mock.result.summary);
      }
    }
  });
});

describe("эталоны и сопоставитель", () => {
  it("эталонные разборы совпадают с результатами мока и проходят проверку", () => {
    for (const id of ["release", "research", "mixed"]) {
      const mock = mockExamples.find((item) => item.id === id);
      const expectation = getExpectationById(id);
      expect(expectation.referenceSummary).toBe(mock?.result.summary);
      expect(expectation.referenceTasks).toEqual(mock?.result.tasks);

      const report = evaluateAgainstExpectation(
        { summary: expectation.referenceSummary, tasks: expectation.referenceTasks },
        expectation
      );
      expect(report.issues).toEqual([]);
      expect(report.ok).toBe(true);
    }
  });

  it("обнаруживает перенос общей даты релиза 18 октября на задачи", () => {
    const expectation = getExpectationById("release");
    const mutated = {
      summary: expectation.referenceSummary,
      tasks: expectation.referenceTasks.map((task) => ({ ...task, deadline: "18 октября" }))
    };
    const report = evaluateAgainstExpectation(mutated, expectation);
    expect(report.ok).toBe(false);
    expect(report.issues.join(" ")).toContain("общий или запрещённый срок");
  });

  it("обнаруживает перенос пятницы в срок задач контрольного примера", () => {
    const expectation = getExpectationById(CONTROL_EXAMPLE_ID);
    const mutated = {
      summary: expectation.referenceSummary,
      tasks: expectation.referenceTasks.map((task) => ({ ...task, deadline: "в пятницу" }))
    };
    expect(evaluateAgainstExpectation(mutated, expectation).ok).toBe(false);
  });

  it("обнаруживает лишнюю или недостающую задачу, выдуманного ответственного и срока", () => {
    const research = getExpectationById("research");
    expect(
      evaluateAgainstExpectation(
        {
          summary: research.referenceSummary,
          tasks: [{ title: "Сделать графики", assignee: null, deadline: null }]
        },
        research
      ).ok
    ).toBe(false);

    const mixed = getExpectationById("mixed");
    const hallucinated = {
      summary: mixed.referenceSummary,
      tasks: mixed.referenceTasks.map((task, i) =>
        i === 2 ? { ...task, assignee: "Ирина", deadline: "к пятнице" } : task
      )
    };
    const report = evaluateAgainstExpectation(hallucinated, mixed);
    expect(report.ok).toBe(false);
    expect(report.issues.length).toBeGreaterThanOrEqual(2);
  });

  it("понимает словоформы числительного восемь в резюме («восьми», «восемью», «восемь»)", () => {
    const expectation = getExpectationById("research");
    for (const form of ["восьми", "восемью", "восемь", "8"]) {
      const summary = `Обсудили результаты ${form} интервью. Польза связана с контекстом записей, пропуски и паузы допустимы. Важны календарь и приватность.`;
      expect(evaluateAgainstExpectation({ summary, tasks: [] }, expectation).ok).toBe(true);
    }
  });

  it("имеет эталоны на все три примера и контрольный пример", () => {
    expect(MEETING_EXPECTATIONS.map((item) => item.id).sort()).toEqual(
      ["release", "research", "mixed", CONTROL_EXAMPLE_ID].sort()
    );
    expect(CONTROL_EXAMPLE_TEXT).toContain("Аня");
  });
});
