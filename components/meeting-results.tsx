import type { SummaryResult } from "@/lib/meeting-contract";
import { CalendarIcon, CheckIcon, FileIcon, InboxIcon, UserIcon } from "./icons";

interface MeetingResultsProps {
  result: SummaryResult;
}

export function MeetingResults({ result }: MeetingResultsProps) {
  return (
    <section className="results" aria-labelledby="results-title" data-state="success">
      <div className="results-heading">
        <div>
          <p className="results-kicker">02 / Результат</p>
          <h2 id="results-title">Итоги встречи</h2>
        </div>
        <span className="result-badge">
          <CheckIcon />
          Готово
        </span>
      </div>

      <article className="summary-card">
        <h3 className="result-label">
          <FileIcon />
          Резюме встречи
        </h3>
        <p className="summary-text">{result.summary}</p>
      </article>

      <article className="tasks-card">
        <h3 className="result-label">
          <CheckIcon />
          {result.tasks.length ? `03 / Задачи · ${result.tasks.length}` : "Задачи"}
        </h3>
        {result.tasks.length === 0 ? (
          <div className="empty-tasks">
            <InboxIcon />
            <span>На встрече не обсуждали задачи</span>
          </div>
        ) : (
          <ol className="tasks-list">
            {result.tasks.map((task, index) => (
              <li key={`${index}-${task.title}`} className="task-item">
                <span className="task-number" aria-hidden="true">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div className="min-w-0">
                  <p className="task-title">{task.title}</p>
                  {task.assignee || task.deadline ? (
                    <div className="task-meta">
                      {task.assignee ? (
                        <span className="task-assignee">
                          <UserIcon />
                          <span>{task.assignee}</span>
                        </span>
                      ) : null}
                      {task.deadline ? (
                        <span className="task-deadline">
                          <CalendarIcon />
                          <span>{task.deadline}</span>
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        )}
      </article>
    </section>
  );
}
