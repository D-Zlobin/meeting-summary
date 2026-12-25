"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  GENERIC_ERROR_MESSAGE,
  MAX_TEXT_LENGTH,
  getInputValidationMessage,
  parseSummaryResult,
  type SummaryResult
} from "@/lib/meeting-contract";
import type { MeetingExample } from "@/lib/meeting-examples";
import { MeetingExamples } from "@/components/meeting-examples";
import { MeetingForm } from "@/components/meeting-form";
import { MeetingResults } from "@/components/meeting-results";
import { MeetingStatus } from "@/components/meeting-status";
import { ThemeToggle, type ThemeName } from "@/components/theme-toggle";

type ScenarioStatus = "idle" | "loading" | "success" | "error";

export default function HomePage() {
  const [text, setText] = useState("");
  const [status, setStatus] = useState<ScenarioStatus>("idle");
  const [result, setResult] = useState<SummaryResult | null>(null);
  const [inputError, setInputError] = useState<string | null>(null);
  const [theme, setTheme] = useState<ThemeName>("light");

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const composerRef = useRef<HTMLDivElement>(null);
  const statusRegionRef = useRef<HTMLDivElement>(null);
  const inFlightRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    return () => abortControllerRef.current?.abort();
  }, []);

  useEffect(() => {
    if (status === "success" || status === "error") {
      statusRegionRef.current?.scrollIntoView({ block: "nearest" });
    }
  }, [status, result]);

  const handleSubmit = useCallback(async () => {
    if (inFlightRef.current) return;

    const trimmed = text.trim();
    setInputError(null);
    setResult(null);

    if (!trimmed || trimmed.length > MAX_TEXT_LENGTH) {
      setInputError(getInputValidationMessage(trimmed.length));
      setStatus("idle");
      textareaRef.current?.focus();
      return;
    }

    inFlightRef.current = true;
    setStatus("loading");

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const response = await fetch("/api/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: trimmed }),
        signal: controller.signal
      });

      const data: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        setStatus("error");
        return;
      }

      const parsed = parseSummaryResult(data);
      if (!parsed) {
        setStatus("error");
        return;
      }

      setResult(parsed);
      setStatus("success");
    } catch {
      if (!controller.signal.aborted) {
        setStatus("error");
      } else {
        setStatus("idle");
      }
    } finally {
      inFlightRef.current = false;
      abortControllerRef.current = null;
    }
  }, [text]);

  function handleTextChange(value: string) {
    setText(value);
    setInputError(null);
    setResult(null);
    if (status !== "loading") setStatus("idle");
  }

  function handleSelectExample(example: MeetingExample) {
    if (inFlightRef.current) return;
    setText(example.text);
    setInputError(null);
    setResult(null);
    setStatus("idle");
    composerRef.current?.scrollIntoView({ block: "start" });
    requestAnimationFrame(() => {
      const element = textareaRef.current;
      if (!element) return;
      element.focus({ preventScroll: true });
      element.setSelectionRange(0, 0);
    });
  }

  function handleToggleTheme() {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }

  return (
    <>
      <header className="site-header">
        <div className="header-inner shell-container">
          <Link className="brand" href="/" aria-label="Суммаризатор — на главную">
            <span className="brand-mark" aria-hidden="true">
              <span className="brand-symbol">∑</span>
            </span>
            <span className="brand-name">
              Суммаризатор<span aria-hidden="true">.</span>
            </span>
          </Link>
          <div className="header-right">
            <span className="header-caption">AI-помощник для команд</span>
            <ThemeToggle theme={theme} onToggle={handleToggleTheme} />
          </div>
        </div>
      </header>

      <main className="page-shell shell-container">
        <section className="hero" aria-labelledby="page-title">
          <div className="hero-main">
            <p className="eyebrow">
              <span className="eyebrow-dot" aria-hidden="true" />
              AI-суммаризация встреч
            </p>
            <h1 id="page-title" className="page-title">
              Из разговора —<br />в понятные итоги
            </h1>
          </div>
          <div className="hero-aside">
            <p className="hero-description">
              Вставьте расшифровку — получите краткое резюме и список задач, с которого удобно продолжить
              работу.
            </p>
            <ol className="hero-output-list">
              <li>
                <span>01</span>
                <strong>Резюме</strong>
                <small>Главные решения</small>
              </li>
              <li>
                <span>02</span>
                <strong>Задачи</strong>
                <small>Что нужно сделать</small>
              </li>
              <li>
                <span>03</span>
                <strong>Детали</strong>
                <small>Ответственные и сроки</small>
              </li>
            </ol>
          </div>
          <div className="hero-ribbon" aria-hidden="true">
            <span className="ribbon-lime" />
            <span className="ribbon-secondary-accent" />
            <span className="ribbon-label">Текст → решения → действия</span>
          </div>
        </section>

        <MeetingForm
          text={text}
          isSubmitting={status === "loading"}
          inputError={inputError}
          onTextChange={handleTextChange}
          onSubmit={handleSubmit}
          textareaRef={textareaRef}
          composerRef={composerRef}
        />

        <div ref={statusRegionRef} id="status-region" className="status-region" aria-live="polite">
          {status === "success" && result ? (
            <MeetingResults result={result} />
          ) : (
            <MeetingStatus
              status={status}
              errorMessage={status === "error" ? GENERIC_ERROR_MESSAGE : undefined}
            />
          )}
        </div>

        <MeetingExamples disabled={status === "loading"} onSelect={handleSelectExample} />
      </main>

      <footer className="site-footer shell-container">
        <div className="footer-inner">
          <span className="footer-brand">
            Суммаризатор<span aria-hidden="true">.</span>
          </span>
          <p>Демонстрационные данные · Ничего не сохраняется</p>
          <span className="footer-note">Меньше переписки. Больше сделанного.</span>
        </div>
      </footer>
    </>
  );
}
