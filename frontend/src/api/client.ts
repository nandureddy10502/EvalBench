import type {
  EvalResultItem,
  EvalRunDetail,
  HealthResponse,
  RunComparisonResponse,
  RunStreamPayload,
  SseRunCompletedEvent,
  SseRunStartedEvent,
  SuiteDetail,
  SuiteSummary,
  TestCase,
  TestCaseCreatePayload,
} from "../types";

const RAW_API_URL = import.meta.env.VITE_API_URL;
export const API_BASE_URL = (
  RAW_API_URL !== undefined
    ? RAW_API_URL
    : import.meta.env.DEV
      ? "http://127.0.0.1:8000"
      : ""
).replace(/\/+$/, "");

export class ApiError extends Error {
  status: number;
  retryAfter?: string | null;

  constructor(message: string, status: number, retryAfter?: string | null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

async function parseErrorResponse(res: Response): Promise<ApiError> {
  let detail = `Request failed with status ${res.status}`;
  try {
    const body = await res.json();
    if (typeof body?.detail === "string") {
      detail = body.detail;
    } else if (Array.isArray(body?.detail) && body.detail[0]?.msg) {
      detail = body.detail[0].msg;
    }
  } catch {
    // Fallback to default message if response body is not JSON
  }
  return new ApiError(detail, res.status, res.headers.get("Retry-After"));
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, init);
  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
  return (await res.json()) as T;
}

export function getHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return fetchJson<HealthResponse>("/health", { signal });
}

export function listSuites(): Promise<SuiteSummary[]> {
  return fetchJson<SuiteSummary[]>("/api/suites");
}

export function getSuiteDetail(suiteId: string): Promise<SuiteDetail> {
  return fetchJson<SuiteDetail>(`/api/suites/${suiteId}`);
}

export function createTestCase(
  suiteId: string,
  payload: TestCaseCreatePayload
): Promise<TestCase> {
  return fetchJson<TestCase>(`/api/suites/${suiteId}/cases`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function getRunDetail(runId: string): Promise<EvalRunDetail> {
  return fetchJson<EvalRunDetail>(`/api/runs/${runId}`);
}

export function compareRuns(
  baselineId: string,
  candidateId: string
): Promise<RunComparisonResponse> {
  const params = new URLSearchParams({
    baseline_id: baselineId,
    candidate_id: candidateId,
  });
  return fetchJson<RunComparisonResponse>(`/api/runs/compare?${params.toString()}`);
}

export interface StreamHandlers {
  onRunStarted: (data: SseRunStartedEvent) => void;
  onCaseResult: (data: EvalResultItem) => void;
  onRunCompleted: (data: SseRunCompletedEvent) => void;
}

/**
 * Stream an evaluation run over POST /api/runs/stream using fetch + ReadableStream.
 * Optional BYOK API key is passed only via X-Gemini-Api-Key header and never persisted.
 */
export async function streamEvalRun(
  payload: RunStreamPayload,
  handlers: StreamHandlers,
  options?: {
    byokApiKey?: string;
    signal?: AbortSignal;
  }
): Promise<void> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "text/event-stream",
  };

  const trimmedKey = options?.byokApiKey?.trim();
  if (trimmedKey) {
    headers["X-Gemini-Api-Key"] = trimmedKey;
  }

  const res = await fetch(`${API_BASE_URL}/api/runs/stream`, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
    signal: options?.signal,
  });

  if (!res.ok) {
    throw await parseErrorResponse(res);
  }

  if (!res.body) {
    throw new Error("Streaming response body is unavailable in this browser.");
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  const dispatchFrame = (rawFrame: string) => {
    const normalized = rawFrame.replace(/\r\n/g, "\n").trim();
    if (!normalized) return;

    let eventName = "message";
    const dataLines: string[] = [];

    for (const line of normalized.split("\n")) {
      if (line.startsWith("event:")) {
        eventName = line.slice("event:".length).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice("data:".length).trim());
      }
    }

    if (dataLines.length === 0) return;
    const rawData = dataLines.join("\n");
    const parsed = JSON.parse(rawData);

    if (eventName === "run_started") {
      handlers.onRunStarted(parsed as SseRunStartedEvent);
    } else if (eventName === "case_result") {
      handlers.onCaseResult(parsed as EvalResultItem);
    } else if (eventName === "run_completed") {
      handlers.onRunCompleted(parsed as SseRunCompletedEvent);
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const frames = buffer.split(/\r?\n\r?\n/);
      buffer = frames.pop() ?? "";
      for (const frame of frames) {
        dispatchFrame(frame);
      }
    }

    // Flush any remaining trailing frame
    buffer += decoder.decode();
    if (buffer.trim()) {
      dispatchFrame(buffer);
    }
  } finally {
    reader.releaseLock();
  }
}
