import type { SummaryResult } from "@/lib/meeting-contract";
import type { MeetingExpectation } from "../fixtures/meeting-expectations";

function matchesAll(text: string, patterns: string[]): boolean {
  return patterns.every((pattern) => new RegExp(pattern, "iu").test(text));
}

function titlesMatch(actualTitle: string, expectedPatterns: string[]): boolean {
  return matchesAll(actualTitle, expectedPatterns);
}

export interface EvaluationReport {
  ok: boolean;
  issues: string[];
}

export function evaluateAgainstExpectation(
  result: SummaryResult,
  expectation: MeetingExpectation
): EvaluationReport {
  const issues: string[] = [];

  for (const fact of expectation.requiredSummaryFacts) {
    if (!matchesAll(result.summary, fact.patterns)) {
      issues.push(`Резюме не содержит обязательный факт: ${fact.fact}`);
    }
  }

  for (const group of expectation.forbiddenSummaryPatterns) {
    if (matchesAll(result.summary, group)) {
      issues.push(`Резюме содержит запрещённое утверждение по шаблону: ${group.join(" + ")}`);
    }
  }

  if (result.tasks.length !== expectation.expectedTasks.length) {
    issues.push(`Ожидалось задач: ${expectation.expectedTasks.length}, получено: ${result.tasks.length}`);
  }

  for (const task of result.tasks) {
    if (expectation.forbiddenDeadlinePatterns.some((p) => new RegExp(p, "iu").test(task.deadline ?? ""))) {
      issues.push(`Срок задачи «${task.title}» содержит общий или запрещённый срок: ${task.deadline}`);
    }
    for (const group of expectation.forbiddenTaskPatterns) {
      if (matchesAll(task.title, group)) {
        issues.push(`Запрещённая задача из рассуждений: «${task.title}» (${group.join(" + ")})`);
      }
    }
  }

  const used = new Set<number>();
  const matchedAssignees: string[] = [];

  for (const expected of expectation.expectedTasks) {
    const index = result.tasks.findIndex(
      (task, i) => !used.has(i) && titlesMatch(task.title, expected.titlePatterns)
    );
    if (index === -1) {
      issues.push(
        `Не найдена ожидаемая задача «${expected.id}» (шаблон: ${expected.titlePatterns.join(" + ")})`
      );
      continue;
    }
    used.add(index);
    const actual = result.tasks[index];

    if (actual.assignee !== expected.assignee) {
      issues.push(
        `Задача «${actual.title}»: ответственный ${JSON.stringify(actual.assignee)} вместо ${JSON.stringify(expected.assignee)}`
      );
    }
    if (
      expected.deadline === null
        ? actual.deadline !== null
        : actual.deadline?.toLowerCase() !== expected.deadline.toLowerCase()
    ) {
      issues.push(
        `Задача «${actual.title}»: срок ${JSON.stringify(actual.deadline)} вместо ${JSON.stringify(expected.deadline)}`
      );
    }
    if (actual.assignee) matchedAssignees.push(actual.assignee);
  }

  return { ok: issues.length === 0, issues };
}
