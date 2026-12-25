import { AlertIcon } from "./icons";

interface MeetingStatusProps {
  status: "idle" | "loading" | "success" | "error";
  errorMessage?: string | null;
}

export function MeetingStatus({ status, errorMessage }: MeetingStatusProps) {
  if (status === "loading") {
    return (
      <div className="loading-card" data-state="loading">
        <span className="spinner" aria-hidden="true" />
        <div>
          <strong>Анализируем встречу…</strong>
          <p>Выделяем решения, задачи, ответственных и сроки.</p>
        </div>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="error-card" data-state="error">
        <AlertIcon />
        <div>
          <strong>Что-то пошло не так</strong>
          <p>{errorMessage}</p>
        </div>
      </div>
    );
  }

  return null;
}
