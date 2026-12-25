"use client";

import type { FormEvent, KeyboardEvent, RefObject } from "react";
import { MAX_TEXT_LENGTH, formatLimit } from "@/lib/meeting-contract";
import { ShieldIcon, SparklesIcon } from "./icons";

interface MeetingFormProps {
  text: string;
  isSubmitting: boolean;
  inputError: string | null;
  onTextChange: (value: string) => void;
  onSubmit: () => void;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  composerRef: RefObject<HTMLDivElement | null>;
}

export function MeetingForm({
  text,
  isSubmitting,
  inputError,
  onTextChange,
  onSubmit,
  textareaRef,
  composerRef
}: MeetingFormProps) {
  const trimmedLength = text.trim().length;
  const isOverLimit = trimmedLength > MAX_TEXT_LENGTH;
  const describedBy = `${inputError ? "input-error" : "meeting-hint"} privacy-note`;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      onSubmit();
    }
  }

  return (
    <div ref={composerRef} className="composer-card">
      <div className="composer-topline">
        <p className="composer-kicker">01 / Исходный текст</p>
        <span className={`composer-state${isSubmitting ? " is-busy" : ""}`}>
          <span className="composer-state-dot" aria-hidden="true" />
          {isSubmitting ? "Анализируем" : "Готов к работе"}
        </span>
      </div>
      <form id="meeting-form" onSubmit={handleSubmit} onKeyDown={handleKeyDown} noValidate>
        <div className="field-heading">
          <label id="meeting-text-label" htmlFor="meeting-text">
            Текст встречи
          </label>
          <span id="character-count" className={`character-count${isOverLimit ? " is-over-limit" : ""}`}>
            {formatLimit(trimmedLength)} / {formatLimit(MAX_TEXT_LENGTH)}
          </span>
        </div>
        <textarea
          ref={textareaRef}
          id="meeting-text"
          name="text"
          rows={10}
          className="meeting-textarea"
          placeholder="Вставьте расшифровку разговора…"
          aria-describedby={describedBy}
          aria-invalid={inputError ? "true" : undefined}
          disabled={isSubmitting}
          spellCheck={true}
          value={text}
          onChange={(event) => onTextChange(event.target.value)}
        />
        <div className="field-footer">
          {!inputError ? (
            <p id="meeting-hint" className="field-hint">
              До {formatLimit(MAX_TEXT_LENGTH)} символов · можно вставить текст с именами участников
            </p>
          ) : (
            <p id="input-error" className="input-error" role="alert">
              {inputError}
            </p>
          )}
        </div>
        <div className="privacy-note" id="privacy-note">
          <ShieldIcon />
          <span>Текст передаётся в Polza.ai для обработки. Не вводите конфиденциальные данные.</span>
        </div>
        <div className="form-actions">
          <span className="keyboard-hint">
            <kbd>Ctrl</kbd>
            <span>+</span>
            <kbd>Enter</kbd>
            <span>для запуска</span>
          </span>
          <button className="primary-button" type="submit" disabled={isSubmitting}>
            <SparklesIcon />
            <span>{isSubmitting ? "Анализируем встречу…" : "Сформировать резюме"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
