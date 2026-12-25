import { expect, test, type TestInfo } from "@playwright/test";
import { GENERIC_ERROR_MESSAGE } from "../../lib/meeting-contract";

const CONTROL_TEXT =
  "Договорились выпустить первую версию в пятницу. Аня подготовит макет, Борис проверит форму.";

async function attachMetrics(testInfo: TestInfo, metrics: Record<string, unknown>) {
  await testInfo.attach("live-metrics", {
    body: JSON.stringify(metrics, null, 2),
    contentType: "application/json"
  });
}

test.describe("Живой E2E через production Route Handler и DeepSeek V4 Pro (только по явному запуску)", () => {
  test("контрольный пример: у Ани и Бориса нет срока пятница", async ({ page }, testInfo) => {
    const started = Date.now();
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.getByLabel("Текст встречи").fill(CONTROL_TEXT);
    await page.getByRole("button", { name: "Сформировать резюме" }).click();
    await expect(page.locator("[data-state='loading']")).toBeVisible();
    await expect(page.locator("[data-state='success']")).toBeVisible();
    const elapsedMs = Date.now() - started;

    const items = page.locator(".task-item");
    await expect(items).toHaveCount(2);
    await expect(items.nth(0)).toContainText("Аня");
    await expect(items.nth(0)).not.toContainText("макет пятница");
    await expect(items.nth(0).locator(".task-deadline")).toHaveCount(0);
    await expect(items.nth(1)).toContainText("Борис");
    await expect(items.nth(1).locator(".task-deadline")).toHaveCount(0);
    await expect(page.locator(".summary-text")).toContainText("пятниц");

    await attachMetrics(testInfo, { scenario: "control", elapsedMs, taskCount: 2, ok: true });
  });

  test("«Ладья»: переключение темы во время реальной загрузки сохраняет состояние и результат эталона", async ({
    page
  }, testInfo) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Использовать пример" }).first().click();
    const inserted = await page.getByLabel("Текст встречи").inputValue();
    expect(inserted.length).toBeGreaterThan(4000);

    const started = Date.now();
    await page.getByRole("button", { name: "Сформировать резюме" }).click();
    await expect(page.locator("[data-state='loading']")).toBeVisible();

    await page.getByRole("button", { name: "Включить светлую тему" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(page.locator("[data-state='loading']")).toBeVisible();
    await expect(page.getByLabel("Текст встречи")).toHaveValue(inserted);
    await expect(page.getByLabel("Текст встречи")).toBeDisabled();

    await expect(page.locator("[data-state='success']")).toBeVisible();
    const elapsedMs = Date.now() - started;
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

    const items = page.locator(".task-item");
    await expect(items).toHaveCount(3);
    await expect(items.nth(0)).toContainText("Алина");
    await expect(items.nth(0).locator(".task-deadline")).toContainText("четверг");
    await expect(items.nth(1)).toContainText("Максим");
    await expect(items.nth(1).locator(".task-deadline")).toHaveCount(0);
    await expect(items.nth(2)).toContainText("Ольга");
    await expect(items.nth(2).locator(".task-deadline")).toContainText("концу следующей недели");
    await expect(page.locator(".task-deadline").allTextContents()).resolves.not.toEqual(
      expect.arrayContaining([expect.stringMatching(/октябр|18/i)])
    );

    await page.getByRole("button", { name: "Включить тёмную тему" }).click();
    await expect(page.locator("[data-state='success']")).toBeVisible();
    await attachMetrics(testInfo, { scenario: "release", elapsedMs, taskCount: 3, ok: true });
  });

  test("«Пульс»: реальный ответ показывает пустой список задач и содержательное резюме", async ({
    page
  }, testInfo) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Использовать пример" }).nth(1).click();
    const started = Date.now();
    await page.getByRole("button", { name: "Сформировать резюме" }).click();
    await expect(page.locator("[data-state='success']")).toBeVisible();
    const elapsedMs = Date.now() - started;

    await expect(page.getByText("На встрече не обсуждали задачи")).toBeVisible();
    await expect(page.locator(".task-item")).toHaveCount(0);
    const summary = await page.locator(".summary-text").textContent();
    expect((summary ?? "").length).toBeGreaterThan(150);
    await attachMetrics(testInfo, { scenario: "research", elapsedMs, taskCount: 0, ok: true });
  });

  test("«Маршрут»: реальный ответ показывает три сочетания метаданных", async ({ page }, testInfo) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Использовать пример" }).nth(2).click();
    const started = Date.now();
    await page.getByRole("button", { name: "Сформировать резюме" }).click();
    await expect(page.locator("[data-state='success']")).toBeVisible();
    const elapsedMs = Date.now() - started;

    const items = page.locator(".task-item");
    await expect(items).toHaveCount(3);
    await expect(items.nth(0).locator(".task-assignee")).toContainText("Ирина");
    await expect(items.nth(0).locator(".task-deadline")).toContainText("к вторнику");
    await expect(items.nth(1).locator(".task-assignee")).toContainText("Лев");
    await expect(items.nth(1).locator(".task-deadline")).toHaveCount(0);
    await expect(items.nth(2).locator(".task-meta")).toHaveCount(0);
    await attachMetrics(testInfo, { scenario: "mixed", elapsedMs, taskCount: 3, ok: true });
  });

  test("ошибка сети (офлайн) сохраняет текст, повторная отправка с реальной моделью успешна", async ({
    page,
    context
  }, testInfo) => {
    await page.goto("/");
    await page.getByLabel("Текст встречи").fill(CONTROL_TEXT);
    await context.setOffline(true);
    await page.getByRole("button", { name: "Сформировать резюме" }).click();
    await expect(page.locator("[data-state='error']")).toContainText(GENERIC_ERROR_MESSAGE);
    await expect(page.getByLabel("Текст встречи")).toHaveValue(CONTROL_TEXT);

    await context.setOffline(false);
    const started = Date.now();
    await page.getByRole("button", { name: "Сформировать резюме" }).click();
    await expect(page.locator("[data-state='success']")).toBeVisible();
    const elapsedMs = Date.now() - started;
    await expect(page.locator(".task-item")).toHaveCount(2);
    await attachMetrics(testInfo, { scenario: "offline-retry-live", retryElapsedMs: elapsedMs, ok: true });
  });
});
