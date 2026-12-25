import { expect, test, type Page, type Route } from "@playwright/test";
import { GENERIC_ERROR_MESSAGE, MAX_TEXT_LENGTH } from "../../lib/meeting-contract";
import { MEETING_EXAMPLES } from "../../lib/meeting-examples";

const VALID_RESULT = {
  summary: "Команда обсудила релиз и договорилась о следующих действиях.",
  tasks: [
    { title: "Обновить макет онбординга", assignee: "Алина", deadline: "к четвергу" },
    { title: "Проверить события аналитики", assignee: "Максим", deadline: null },
    { title: "Собрать примеры писем", assignee: null, deadline: null }
  ]
};

async function interceptApi(page: Page, autoResponse?: { status: number; body: unknown }) {
  const pending: Array<{ route: Route; body: unknown }> = [];
  let calls = 0;

  await page.route("**/api/summarize", async (route) => {
    calls += 1;
    pending.push({ route, body: route.request().postDataJSON() });
    if (autoResponse) {
      const item = pending.shift();
      await item?.route.fulfill({
        status: autoResponse.status,
        contentType: "application/json",
        body: JSON.stringify(autoResponse.body)
      });
    }
  });

  return {
    count: () => calls,
    pendingCount: () => pending.length,
    async releaseNext(status: number, body: unknown) {
      const item = pending.shift();
      if (!item) throw new Error("Нет ожидающего запроса к API");
      await item.route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(body)
      });
    }
  };
}

async function submitButton(page: Page) {
  return page.getByRole("button", { name: /Сформировать резюме|Анализируем встречу/ });
}

async function expectNoHorizontalOverflow(page: Page) {
  const metrics = await page.evaluate(() => ({
    innerWidth: window.innerWidth,
    docScrollWidth: document.documentElement.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth
  }));
  expect(metrics.docScrollWidth, JSON.stringify(metrics)).toBeLessThanOrEqual(metrics.innerWidth);
  expect(metrics.bodyScrollWidth, JSON.stringify(metrics)).toBeLessThanOrEqual(metrics.innerWidth);
}

test.describe("React-интерфейс «Суммаризатор» (подменённый API)", () => {
  test("начальная светлая тема независимо от системной, отсутствие тёмной вспышки и служебных меток мока", async ({
    browser,
    baseURL
  }) => {
    const context = await browser.newContext({
      colorScheme: "dark",
      viewport: { width: 1280, height: 900 }
    });
    const page = await context.newPage();
    const htmlResponse = await page.request.get(`${baseURL}/`);
    const html = await htmlResponse.text();
    expect(html).toContain('data-theme="light"');
    expect(html).not.toContain('data-theme="dark"');

    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
    await expect(page.getByLabel("Текст встречи")).toBeVisible();
    await expect(page.locator("#character-count")).toHaveText("0 / 50 000");
    await expect(page.getByText("Текст передаётся в Polza.ai")).toBeVisible();
    await expect(page.getByRole("button", { name: "Использовать пример" })).toHaveCount(3);
    await expect(page.getByText("Мок интерфейса")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Включить тёмную тему" })).toBeVisible();
    await context.close();
  });

  test("пустой и пробельный ввод показывают ошибку без сетевого запроса", async ({ page }) => {
    const api = await interceptApi(page);
    await page.goto("/");

    await page.getByRole("button", { name: "Сформировать резюме" }).click();
    const error = page.locator("#input-error");
    await expect(error).toHaveText("Введите текст встречи");
    const textarea = page.getByLabel("Текст встречи");
    await expect(textarea).toHaveAttribute("aria-invalid", "true");
    await expect(textarea).toHaveAttribute("aria-describedby", /input-error/);
    await expect(textarea).toBeFocused();

    await textarea.fill("   \n\t  ");
    await expect(error).toHaveCount(0);
    await expect(textarea).not.toHaveAttribute("aria-invalid", "true");
    await textarea.press("Control+Enter");
    await expect(error).toHaveText("Введите текст встречи");
    expect(api.count()).toBe(0);
  });

  test("превышение лимита блокирует fetch, сообщает лимит и сохраняет текст", async ({ page }) => {
    const api = await interceptApi(page);
    await page.goto("/");
    const textarea = page.getByLabel("Текст встречи");
    const longText = `  ${"б".repeat(MAX_TEXT_LENGTH + 1)}  `;
    await textarea.fill(longText);
    await expect(page.locator("#character-count")).toHaveClass(/is-over-limit/);
    await page.getByRole("button", { name: "Сформировать резюме" }).click();
    await expect(page.locator("#input-error")).toContainText("50");
    expect(await page.locator("#input-error").textContent()).toContain("50 000");
    await expect(textarea).toHaveValue(longText);
    expect(api.count()).toBe(0);
  });

  test("три примера вставляются полностью без автоматической отправки, фокусируются и редактируются", async ({
    page
  }) => {
    const api = await interceptApi(page);
    await page.goto("/");
    const textarea = page.getByLabel("Текст встречи");
    const buttons = page.getByRole("button", { name: "Использовать пример" });

    for (let i = 0; i < 3; i++) {
      await buttons.nth(i).click();
      await expect(textarea).toHaveValue(MEETING_EXAMPLES[i].text);
      await expect(textarea).toBeFocused();
      expect(api.count()).toBe(0);
    }

    await textarea.fill(MEETING_EXAMPLES[2].text + "\nДополнение");
    await expect(textarea).toContainText("Дополнение");
    expect(api.count()).toBe(0);
  });

  test("загрузка сразу видна, блокирует контролы, исключает дубли, результат очищается при редактировании", async ({
    page
  }) => {
    const api = await interceptApi(page);
    await page.goto("/");
    const textarea = page.getByLabel("Текст встречи");
    const submit = await submitButton(page);

    await textarea.fill("Алина: Обсудим запуск.");
    await submit.click();

    await expect(page.locator("[data-state='loading']")).toBeVisible();
    await expect(page.locator("[data-state='loading']")).toContainText("Анализируем встречу…");
    await expect(textarea).toBeDisabled();
    await expect(submit).toBeDisabled();
    await expect(page.getByRole("button", { name: "Использовать пример" }).first()).toBeDisabled();

    await textarea.evaluate((el) => {
      const form = el.closest("form");
      form?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      form?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    await page.keyboard.press("Control+Enter");
    expect(api.count()).toBe(1);

    await api.releaseNext(200, { ...VALID_RESULT, extraField: "не должен влиять" });
    await expect(page.locator("[data-state='success']")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Итоги встречи" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Резюме встречи" })).toBeVisible();
    await expect(page.locator(".task-item")).toHaveCount(3);

    const items = page.locator(".task-item");
    await expect(items.nth(0).locator(".task-assignee")).toContainText("Алина");
    await expect(items.nth(0).locator(".task-deadline")).toContainText("к четвергу");
    await expect(items.nth(1).locator(".task-assignee")).toContainText("Максим");
    await expect(items.nth(1).locator(".task-deadline")).toHaveCount(0);
    await expect(items.nth(2).locator(".task-meta")).toHaveCount(0);
    await expect(page.locator(".results")).not.toContainText("null");

    await expect(textarea).toBeEnabled();
    await expect(submit).toBeEnabled();
    await expect(page.getByRole("button", { name: "Использовать пример" }).first()).toBeEnabled();

    await textarea.fill("Алина: Изменили текст встречи.");
    await expect(page.locator("[data-state='success']")).toHaveCount(0);
    await expect(page.locator("#status-region")).toBeEmpty();
  });

  test("отсутствие задач показывает явное сообщение, все сочетания сроков работают", async ({ page }) => {
    await interceptApi(page, {
      status: 200,
      body: { summary: "Обсудили результаты интервью без решений.", tasks: [] }
    });
    await page.goto("/");
    await page.getByLabel("Текст встречи").fill("Ника: Просто обсудили интервью.");
    await page.getByRole("button", { name: "Сформировать резюме" }).click();
    await expect(page.getByText("На встрече не обсуждали задачи")).toBeVisible();
    await expect(page.locator(".tasks-list")).toHaveCount(0);
  });

  test("ошибки сети, таймаута, 502 и битого 200 сохраняют текст и позволяют повторить успешно", async ({
    page
  }) => {
    let mode: "ok" | "502" | "504" | "bad200" | "abort" = "ok";
    let requestCount = 0;
    await page.route("**/api/summarize", async (route) => {
      requestCount += 1;
      if (mode === "abort") return route.abort("failed");
      if (mode === "502") {
        return route.fulfill({
          status: 502,
          contentType: "application/json",
          body: JSON.stringify({ error: { code: "LLM_ERROR", message: GENERIC_ERROR_MESSAGE } })
        });
      }
      if (mode === "504") {
        return route.fulfill({
          status: 504,
          contentType: "application/json",
          body: JSON.stringify({ error: { code: "LLM_TIMEOUT", message: GENERIC_ERROR_MESSAGE } })
        });
      }
      if (mode === "bad200") {
        return route.fulfill({ status: 200, contentType: "application/json", body: '{"tasks":' });
      }
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(VALID_RESULT)
      });
    });

    await page.goto("/");
    const textarea = page.getByLabel("Текст встречи");
    const original = "Важная расшифровка встречи, которую нельзя терять.";
    await textarea.fill(original);

    for (const errorMode of ["502", "504", "bad200", "abort"] as const) {
      mode = errorMode;
      await page.getByRole("button", { name: "Сформировать резюме" }).click();
      await expect(page.locator("[data-state='error']")).toContainText(GENERIC_ERROR_MESSAGE);
      await expect(textarea).toHaveValue(original);
      await expect(textarea).toBeEnabled();
      await expect(page.getByRole("button", { name: "Сформировать резюме" })).toBeEnabled();
    }

    mode = "ok";
    await page.getByRole("button", { name: "Сформировать резюме" }).click();
    await expect(page.locator("[data-state='success']")).toBeVisible();
    await expect(page.locator("[data-state='error']")).toHaveCount(0);

    const beforeShortcut = requestCount;
    await page.getByLabel("Текст встречи").press("Meta+Enter");
    await expect.poll(() => requestCount).toBe(beforeShortcut + 1);
    await expect(page.locator("[data-state='success']")).toBeVisible();
  });

  test("Ctrl/Cmd+Enter при повторных нажатиях создаёт ровно один запрос", async ({ page }) => {
    const api = await interceptApi(page);
    await page.goto("/");
    const textarea = page.getByLabel("Текст встречи");
    await textarea.fill("Текст для проверки Ctrl+Enter");
    await textarea.press("Control+Enter");
    await expect(page.locator("[data-state='loading']")).toBeVisible();
    await textarea.evaluate((el) => {
      el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true }));
      el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", metaKey: true, bubbles: true }));
    });
    expect(api.count()).toBe(1);
    await api.releaseNext(200, VALID_RESULT);
    await expect(page.locator("[data-state='success']")).toBeVisible();
  });

  test("переключатель тем меняет тему и сохраняет текст, результат, ошибку и не отправляет запросы", async ({
    page
  }) => {
    const api = await interceptApi(page, { status: 200, body: VALID_RESULT });
    await page.goto("/");

    await page.getByLabel("Текст встречи").fill("Сохраняемый текст");
    await page.getByRole("button", { name: "Сформировать резюме" }).click();
    await expect(page.locator("[data-state='success']")).toBeVisible();
    expect(api.count()).toBe(1);

    await page.getByRole("button", { name: "Включить тёмную тему" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
    await expect(page.getByRole("button", { name: "Включить светлую тему" })).toBeVisible();
    await expect(page.getByLabel("Текст встречи")).toHaveValue("Сохраняемый текст");
    await expect(page.locator("[data-state='success']")).toBeVisible();

    await page.getByLabel("Текст встречи").fill("");
    await page.getByRole("button", { name: "Сформировать резюме" }).click();
    await expect(page.locator("#input-error")).toHaveText("Введите текст встречи");
    await page.getByRole("button", { name: "Включить светлую тему" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(page.locator("#input-error")).toHaveText("Введите текст встречи");
    expect(api.count()).toBe(1);
  });

  test("полный сценарий проходится только с клавиатуры и фокус виден", async ({ page }) => {
    const api = await interceptApi(page, { status: 200, body: VALID_RESULT });
    await page.goto("/");

    await page.keyboard.press("Tab");
    await expect(page.locator(".brand")).toBeFocused();
    await page.keyboard.press("Tab");
    const toggle = page.getByRole("button", { name: "Включить тёмную тему" });
    await expect(toggle).toBeFocused();
    const outlineStyle = await toggle.evaluate((el) => getComputedStyle(el).outlineStyle);
    expect(outlineStyle).not.toBe("none");
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    await page.keyboard.press("Tab");
    await expect(page.getByLabel("Текст встречи")).toBeFocused();
    await page.keyboard.type("Клавиатурный сценарий встречи");
    await page.keyboard.press("Tab");
    const submit = await submitButton(page);
    await expect(submit).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("[data-state='success']")).toBeVisible();
    expect(api.count()).toBe(1);
  });
});

test.describe("Адаптивность, области нажатия, темы и WCAG AA контраст", () => {
  const viewports = [
    { width: 320, height: 720 },
    { width: 375, height: 812 },
    { width: 430, height: 932 },
    { width: 1920, height: 1080 }
  ];

  for (const vp of viewports) {
    test.setTimeout(120_000);
    test(`размеры ${vp.width}x${vp.height}: обе темы, состояния, отсутствие переполнения и область >=44px`, async ({
      page
    }) => {
      await page.setViewportSize(vp);
      let nextAction: "success" | "error" = "success";
      let releasePending: (() => Promise<void>) | null = null;
      await page.route("**/api/summarize", async (route) => {
        if (nextAction === "error") {
          await route.fulfill({
            status: 502,
            contentType: "application/json",
            body: JSON.stringify({ error: { code: "LLM_ERROR", message: GENERIC_ERROR_MESSAGE } })
          });
          return;
        }
        await new Promise<void>((resolve) => {
          releasePending = async () => {
            await route.fulfill({
              status: 200,
              contentType: "application/json",
              body: JSON.stringify({
                summary: `${"СверхдлиннаяНеразрывнаяСтрока".repeat(12)} — длинное резюме.`,
                tasks: [
                  {
                    title: "СверхдлиннаяНеразрывнаяСтрока".repeat(12),
                    assignee: "СверхдлиннаяНеразрывнаяСтрока".repeat(12),
                    deadline: "к концу следующей недели"
                  }
                ]
              })
            });
            resolve();
          };
        });
      });
      await page.goto("/");

      async function checkGeometry(label: string) {
        await expectNoHorizontalOverflow(page);
        const interactive = page.locator("a, button, textarea");
        const count = await interactive.count();
        for (let i = 0; i < count; i++) {
          const box = await interactive.nth(i).boundingBox();
          expect(box, `${label} элемент #${i}`).not.toBeNull();
          if (!box) continue;
          expect(box.height, `${label} высота элемента #${i}`).toBeGreaterThanOrEqual(44);
          const tagName = await interactive.nth(i).evaluate((el) => el.tagName);
          if (tagName !== "TEXTAREA") {
            expect(box.width, `${label} ширина элемента #${i}`).toBeGreaterThanOrEqual(44);
          }
          expect(box.x, `${label} x элемента #${i}`).toBeGreaterThanOrEqual(-0.5);
          expect(box.x + box.width, `${label} правый край элемента #${i}`).toBeLessThanOrEqual(
            vp.width + 0.5
          );
        }
      }

      for (const theme of ["dark", "light"] as const) {
        await page.goto("/");
        await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
        if (theme === "dark") {
          await page.getByRole("button", { name: "Включить тёмную тему" }).click();
        }
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);

        await checkGeometry(`${theme}/idle`);
        const contrastIdle = await measureContrast(page);
        expect(contrastIdle.failures, `${theme} idle contrast`).toEqual([]);

        await page.getByRole("button", { name: "Использовать пример" }).first().click();
        await expect(page.getByLabel("Текст встречи")).toHaveValue(MEETING_EXAMPLES[0].text);
        await checkGeometry(`${theme}/example`);

        nextAction = "success";
        await page.getByRole("button", { name: "Сформировать резюме" }).click();
        await expect(page.locator("[data-state='loading']")).toBeVisible();
        await checkGeometry(`${theme}/loading`);
        const contrastLoading = await measureContrast(page);
        expect(contrastLoading.failures, `${theme} loading contrast`).toEqual([]);
        expect(releasePending).not.toBeNull();
        await releasePending!();
        await expect(page.locator("[data-state='success']")).toBeVisible();
        await checkGeometry(`${theme}/result-long-words`);
        const contrastResult = await measureContrast(page);
        expect(contrastResult.failures, `${theme} result contrast`).toEqual([]);

        await page.getByLabel("Текст встречи").fill("");
        await page.getByRole("button", { name: "Сформировать резюме" }).click();
        await expect(page.locator("#input-error")).toBeVisible();
        await checkGeometry(`${theme}/input-error`);
        const contrastError = await measureContrast(page);
        expect(contrastError.failures, `${theme} input-error contrast`).toEqual([]);

        nextAction = "error";
        await page.getByLabel("Текст встречи").fill("Текст для ошибки обработки");
        await page.getByRole("button", { name: "Сформировать резюме" }).click();
        await expect(page.locator("[data-state='error']")).toBeVisible();
        await checkGeometry(`${theme}/error`);
        const contrastProcError = await measureContrast(page);
        expect(contrastProcError.failures, `${theme} error contrast`).toEqual([]);
      }
    });
  }
});

interface ContrastReport {
  failures: string[];
  checked: number;
}

async function measureContrast(page: Page): Promise<ContrastReport> {
  return page.evaluate(() => {
    function parseRgb(value: string): [number, number, number, number] | null {
      const m = value.match(/rgba?\(([^)]+)\)/);
      if (!m) return null;
      const parts = m[1]
        .split(/[,/\s]+/)
        .filter(Boolean)
        .map(Number);
      if (parts.length < 3 || parts.some((n) => Number.isNaN(n))) return null;
      return [parts[0], parts[1], parts[2], parts.length >= 4 ? parts[3] : 1];
    }

    function compositeOver(fg: [number, number, number, number], bg: [number, number, number, number]) {
      const a = fg[3] + bg[3] * (1 - fg[3]);
      if (a === 0) return [0, 0, 0, 0] as [number, number, number, number];
      return [
        (fg[0] * fg[3] + bg[0] * bg[3] * (1 - fg[3])) / a,
        (fg[1] * fg[3] + bg[1] * bg[3] * (1 - fg[3])) / a,
        (fg[2] * fg[3] + bg[2] * bg[3] * (1 - fg[3])) / a,
        a
      ] as [number, number, number, number];
    }

    function effectiveBackground(el: Element): [number, number, number, number] {
      let node: Element | null = el;
      const layers: Array<[number, number, number, number]> = [];
      while (node) {
        const bg = parseRgb(getComputedStyle(node).backgroundColor);
        if (bg && bg[3] > 0) layers.push(bg);
        if (bg && bg[3] >= 1) break;
        node = node.parentElement;
      }
      layers.push([15, 17, 24, 1]);
      let result = layers[layers.length - 1];
      for (let i = layers.length - 2; i >= 0; i--) result = compositeOver(layers[i], result);
      return result;
    }

    function luminance(rgb: [number, number, number]) {
      const [r, g, b] = rgb.map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }

    function contrast(fg: [number, number, number], bg: [number, number, number]) {
      const l1 = luminance(fg);
      const l2 = luminance(bg);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    }

    const failures: string[] = [];
    let checked = 0;
    const selectors = "p, h1, h2, h3, label, span, strong, a, button";
    for (const el of Array.from(document.querySelectorAll(selectors))) {
      if (el.closest("[aria-hidden='true']") || el.getAttribute("aria-hidden") === "true") continue;
      if (el.closest("button:disabled, [aria-disabled='true']") || el.hasAttribute("disabled")) continue;
      const htmlEl = el as HTMLElement;
      if (!htmlEl.offsetParent && getComputedStyle(htmlEl).position !== "fixed") continue;
      const text = (htmlEl.textContent || "").trim();
      if (!text) continue;
      // Skip containers whose direct text nodes are empty (only child elements hold text)
      const hasOwnText = Array.from(el.childNodes).some(
        (n) => n.nodeType === Node.TEXT_NODE && (n.textContent || "").trim().length > 0
      );
      if (!hasOwnText) continue;

      const style = getComputedStyle(htmlEl);
      const fg = parseRgb(style.color);
      if (!fg) continue;
      const bg = effectiveBackground(htmlEl);
      const ratio = contrast([fg[0], fg[1], fg[2]], [bg[0], bg[1], bg[2]]);
      const fontSize = parseFloat(style.fontSize);
      const fontWeight = Number(style.fontWeight) || 400;
      const isLarge = fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700);
      const threshold = isLarge ? 3 : 4.5;
      checked += 1;
      if (ratio + 0.01 < threshold) {
        failures.push(
          `${text.slice(0, 40)}: ${ratio.toFixed(2)} < ${threshold} (цвет ${style.color} на ${style.backgroundColor})`
        );
      }
    }
    return { failures, checked };
  });
}

test("на странице ровно один live-регион, у кнопок понятные доступные имена", async ({ page }) => {
  await interceptApi(page, { status: 200, body: VALID_RESULT });
  await page.goto("/");
  await expect(page.locator("[aria-live]:not(#__next-route-announcer__)")).toHaveCount(1);
  await expect(page.locator("#status-region")).toHaveAttribute("aria-live", "polite");
  await page.getByLabel("Текст встречи").fill("Короткая проверка live-регионов");
  await page.getByRole("button", { name: "Сформировать резюме" }).click();
  await expect(page.locator("[data-state='success']")).toBeVisible();
  await expect(page.locator("[aria-live]:not(#__next-route-announcer__)")).toHaveCount(1);
});
