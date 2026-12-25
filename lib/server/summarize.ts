import { parseSummaryResult, type SummaryResult } from "@/lib/meeting-contract";
import {
  PolzaConfigError,
  PolzaHttpError,
  PolzaResponseError,
  requestPolzaCompletion
} from "@/lib/server/polza";

export const LLM_TIMEOUT_MS = 55_000;

export class SummarizeTimeoutError extends Error {
  constructor() {
    super("Model request timed out");
    this.name = "SummarizeTimeoutError";
  }
}

export class SummarizeProviderError extends Error {
  readonly providerStatus: number | null;

  constructor(providerStatus: number | null = null) {
    super("Model processing failed");
    this.name = "SummarizeProviderError";
    this.providerStatus = providerStatus;
  }
}

export class SummarizeConfigError extends Error {
  constructor() {
    super("Model configuration is missing");
    this.name = "SummarizeConfigError";
  }
}

export async function summarizeMeetingText(
  text: string,
  options: {
    timeoutMs?: number;
    signal?: AbortSignal;
    fetchImpl?: typeof fetch;
  } = {}
): Promise<SummaryResult> {
  const timeoutMs = options.timeoutMs ?? LLM_TIMEOUT_MS;
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const externalSignal = options.signal;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener("abort", onExternalAbort, { once: true });
  }

  try {
    const content = await requestPolzaCompletion({
      text,
      signal: controller.signal,
      fetchImpl: options.fetchImpl
    });

    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch {
      throw new SummarizeProviderError();
    }

    const result = parseSummaryResult(parsed);
    if (!result) {
      throw new SummarizeProviderError();
    }
    return result;
  } catch (error) {
    if (timedOut) {
      throw new SummarizeTimeoutError();
    }
    if (error instanceof SummarizeProviderError) {
      throw error;
    }
    if (error instanceof PolzaConfigError) {
      throw new SummarizeConfigError();
    }
    if (error instanceof PolzaHttpError) {
      throw new SummarizeProviderError(error.providerStatus);
    }
    if (error instanceof PolzaResponseError || (error instanceof Error && error.name === "AbortError")) {
      throw new SummarizeProviderError();
    }
    throw new SummarizeProviderError();
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener("abort", onExternalAbort);
  }
}
