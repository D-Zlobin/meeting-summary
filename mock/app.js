import { examples, MAX_TEXT_LENGTH } from "./examples.js";

const form = document.querySelector("#meeting-form");
const textarea = document.querySelector("#meeting-text");
const submitButton = document.querySelector("#submit-button");
const characterCount = document.querySelector("#character-count");
const meetingHint = document.querySelector("#meeting-hint");
const inputError = document.querySelector("#input-error");
const statusRegion = document.querySelector("#status-region");
const examplesList = document.querySelector("#examples-list");

let isSubmitting = false;

function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", `#icon-${name}`);
  svg.append(use);
  return svg;
}

function clearStatus() {
  statusRegion.replaceChildren();
}

function clearInputError() {
  inputError.hidden = true;
  inputError.textContent = "";
  meetingHint.hidden = false;
  textarea.removeAttribute("aria-invalid");
}

function showInputError(message) {
  meetingHint.hidden = true;
  inputError.textContent = message;
  inputError.hidden = false;
  textarea.setAttribute("aria-invalid", "true");
}

function updateCharacterCount() {
  const length = textarea.value.trim().length;
  characterCount.textContent = `${length.toLocaleString("ru-RU")} / ${MAX_TEXT_LENGTH.toLocaleString("ru-RU")}`;
  characterCount.classList.toggle("is-over-limit", length > MAX_TEXT_LENGTH);
}

function setSubmitting(value) {
  isSubmitting = value;
  textarea.disabled = value;
  submitButton.disabled = value;
  submitButton.querySelector("span").textContent = value ? "Анализируем встречу…" : "Сформировать резюме";
  examplesList.querySelectorAll("button").forEach((button) => {
    button.disabled = value;
  });
}

function renderLoading() {
  const card = document.createElement("div");
  card.className = "loading-card";

  const spinner = document.createElement("span");
  spinner.className = "spinner";
  spinner.setAttribute("aria-hidden", "true");

  const content = document.createElement("div");
  const title = document.createElement("strong");
  title.textContent = "Анализируем встречу…";
  const description = document.createElement("p");
  description.textContent = "Выделяем решения, задачи, ответственных и сроки.";
  content.append(title, description);
  card.append(spinner, content);
  statusRegion.replaceChildren(card);
}

function renderError(message) {
  const card = document.createElement("div");
  card.className = "error-card";
  const content = document.createElement("div");
  const title = document.createElement("strong");
  title.textContent = "Что-то пошло не так";
  const description = document.createElement("p");
  description.textContent = message;
  content.append(title, description);
  card.append(icon("alert"), content);
  statusRegion.replaceChildren(card);
}

function isValidResult(result) {
  if (!result || typeof result.summary !== "string" || !result.summary.trim() || !Array.isArray(result.tasks)) {
    return false;
  }

  return result.tasks.every((task) => {
    if (!task || typeof task.title !== "string" || !task.title.trim()) return false;
    const validAssignee = task.assignee === null || (typeof task.assignee === "string" && task.assignee.trim());
    const validDeadline = task.deadline === null || (typeof task.deadline === "string" && task.deadline.trim());
    return Boolean(validAssignee && validDeadline);
  });
}

function renderResult(result) {
  const results = document.createElement("section");
  results.className = "results";
  results.setAttribute("aria-labelledby", "results-title");

  const heading = document.createElement("div");
  heading.className = "results-heading";
  const title = document.createElement("h2");
  title.id = "results-title";
  title.textContent = "Итоги встречи";
  const badge = document.createElement("span");
  badge.className = "result-badge";
  badge.append(icon("check"), document.createTextNode("Готово"));
  heading.append(title, badge);

  const summaryCard = document.createElement("article");
  summaryCard.className = "summary-card";
  const summaryLabel = document.createElement("h3");
  summaryLabel.className = "result-label";
  summaryLabel.append(icon("file"), document.createTextNode("Резюме встречи"));
  const summary = document.createElement("p");
  summary.className = "summary-text";
  summary.textContent = result.summary;
  summaryCard.append(summaryLabel, summary);

  const tasksCard = document.createElement("article");
  tasksCard.className = "tasks-card";
  const tasksLabel = document.createElement("h3");
  tasksLabel.className = "result-label";
  tasksLabel.append(icon("check"), document.createTextNode(`Задачи${result.tasks.length ? ` · ${result.tasks.length}` : ""}`));
  tasksCard.append(tasksLabel);

  if (result.tasks.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-tasks";
    empty.append(icon("inbox"), document.createTextNode("На встрече не обсуждали задачи"));
    tasksCard.append(empty);
  } else {
    const list = document.createElement("ol");
    list.className = "tasks-list";

    result.tasks.forEach((task, index) => {
      const item = document.createElement("li");
      item.className = "task-item";
      const number = document.createElement("span");
      number.className = "task-number";
      number.textContent = String(index + 1).padStart(2, "0");
      number.setAttribute("aria-hidden", "true");

      const content = document.createElement("div");
      const taskTitle = document.createElement("p");
      taskTitle.className = "task-title";
      taskTitle.textContent = task.title;
      content.append(taskTitle);

      if (task.assignee || task.deadline) {
        const meta = document.createElement("div");
        meta.className = "task-meta";
        if (task.assignee) {
          const assignee = document.createElement("span");
          assignee.append(icon("user"), document.createTextNode(task.assignee));
          meta.append(assignee);
        }
        if (task.deadline) {
          const deadline = document.createElement("span");
          deadline.append(icon("calendar"), document.createTextNode(task.deadline));
          meta.append(deadline);
        }
        content.append(meta);
      }

      item.append(number, content);
      list.append(item);
    });

    tasksCard.append(list);
  }

  results.append(heading, summaryCard, tasksCard);
  statusRegion.replaceChildren(results);
}

function selectExample(exampleId) {
  if (isSubmitting) return;
  const example = examples.find((item) => item.id === exampleId);
  if (!example) return;

  textarea.value = example.text;
  clearStatus();
  clearInputError();
  updateCharacterCount();
  document.querySelector(".composer-card").scrollIntoView({ behavior: "smooth", block: "start" });
  textarea.focus({ preventScroll: true });
  textarea.setSelectionRange(0, 0);
}

function renderExamples() {
  examples.forEach((example) => {
    const card = document.createElement("article");
    card.className = "example-card";

    const topline = document.createElement("div");
    topline.className = "example-topline";
    const exampleIcon = document.createElement("span");
    exampleIcon.className = "example-icon";
    exampleIcon.append(icon("file"));
    const tag = document.createElement("span");
    tag.className = "example-tag";
    tag.textContent = example.tag;
    topline.append(exampleIcon, tag);

    const title = document.createElement("h3");
    title.textContent = example.title;
    const description = document.createElement("p");
    description.textContent = example.description;
    const button = document.createElement("button");
    button.className = "example-button";
    button.type = "button";
    button.dataset.exampleId = example.id;
    button.append(document.createTextNode("Использовать пример"), icon("arrow"));
    button.addEventListener("click", () => selectExample(example.id));

    card.append(topline, title, description, button);
    examplesList.append(card);
  });
}

textarea.addEventListener("input", () => {
  updateCharacterCount();
  clearInputError();
  clearStatus();
});

examplesList.addEventListener("keydown", (event) => {
  if (event.key === "Enter" || event.key === " ") {
    event.stopPropagation();
  }
});

form.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter" && !isSubmitting) {
    event.preventDefault();
    form.requestSubmit();
  }
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (isSubmitting) return;

  const text = textarea.value.trim();
  clearInputError();
  clearStatus();

  if (!text) {
    showInputError("Введите текст встречи");
    textarea.focus();
    return;
  }

  if (text.length > MAX_TEXT_LENGTH) {
    showInputError(`Сократите текст до ${MAX_TEXT_LENGTH.toLocaleString("ru-RU")} символов`);
    textarea.focus();
    return;
  }

  setSubmitting(true);
  renderLoading();

  try {
    const response = await fetch("/api/summarize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text })
    });

    const data = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(data?.error?.message || "Не удалось обработать встречу. Попробуйте ещё раз");
    }
    if (!isValidResult(data)) {
      throw new Error("Не удалось обработать встречу. Попробуйте ещё раз");
    }

    renderResult(data);
  } catch {
    renderError("Не удалось обработать встречу. Попробуйте ещё раз");
  } finally {
    setSubmitting(false);
  }

  statusRegion.scrollIntoView({ behavior: "smooth", block: "nearest" });
});

renderExamples();
updateCharacterCount();
