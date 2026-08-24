/**
 * Typed REST + SSE API client for the AgentWatch dashboard.
 *
 * Reuses the TrackForge dashboard pattern (commit 441c05f): a single typed
 * `client` with per-resource namespaces + a streaming `streamEvents` helper
 * built on Server-Sent Events.
 */
export interface AgentRun {
  runId: string;
  state: "created" | "running" | "checkpointed" | "recovered" | "completed" | "failed";
  step: number;
  startedAt: string;
  endedAt: string | null;
  usage: {
    input: number;
    output: number;
    cost: number;
  };
}

export interface LogEvent {
  runId: string;
  step: number;
  timestamp: number;
  type: string;
  data: Record<string, unknown>;
}

export interface CheckpointInfo {
  tag: string;
  step: number;
  ts: number;
  state: string;
}

export interface Alert {
  id: string;
  runId: string;
  kind: "loop" | "cost" | "step" | "timeout";
  reason: string;
  step: number;
  ts: number;
  acknowledged: boolean;
}

export interface ApiResponse<T> {
  data: T;
  error?: string;
}

const DEFAULT_BASE =
  (typeof import.meta !== "undefined" && import.meta.env?.VITE_API_BASE) ||
  (typeof window !== "undefined" ? window.location.origin : "http://localhost:4000");

function base(): string {
  return (
    (typeof process !== "undefined" && process.env?.AGENTWATCH_API_BASE) ||
    DEFAULT_BASE
  ).replace(/\/+$/, "");
}

/**
 * Parse an SSE event payload. Each event line is `data: {json}`.
 * We accumulate `data:` lines then JSON.parse the blob.
 */
function parseSseData(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public body?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${base()}${path}`;
  const res = await fetch(url, { headers: { "Content-Type": "application/json" }, ...init });
  const text = await res.text();
  let parsed: unknown;
  try {
    parsed = text ? JSON.parse(text) : undefined;
  } catch {
    parsed = text;
  }
  if (!res.ok) {
    throw new ApiError(
      `HTTP ${res.status}: ${typeof parsed === "object" && parsed && "error" in parsed ? String((parsed as { error: string }).error) : text}`,
      res.status,
      parsed,
    );
  }
  return (parsed as { data?: T }).data ?? (parsed as T);
}

/** Create a fresh fetch with the API base baked in — for direct streaming. */
export function apiBase(): string {
  return base();
}

export const client = {
  /** Active + recently completed runs */
  async listRuns(): Promise<AgentRun[]> {
    return request<AgentRun[]>("/api/runs");
  },

  /** Single run detail (including latest state) */
  async getRun(runId: string): Promise<AgentRun> {
    return request<AgentRun>(`/api/runs/${encodeURIComponent(runId)}`);
  },

  /** Paginated log events for a run */
  async getRunLogs(runId: string, opts?: { sinceStep?: number; limit?: number }): Promise<LogEvent[]> {
    const q = new URLSearchParams();
    if (opts?.sinceStep !== undefined) q.set("sinceStep", String(opts.sinceStep));
    if (opts?.limit !== undefined) q.set("limit", String(opts.limit));
    const qs = q.toString();
    return request<LogEvent[]>(`/api/runs/${encodeURIComponent(runId)}/logs${qs ? `?${qs}` : ""}`);
  },

  /** Checkpoint recovery points for a run */
  async getCheckpoints(runId: string): Promise<CheckpointInfo[]> {
    return request<CheckpointInfo[]>(`/api/runs/${encodeURIComponent(runId)}/checkpoints`);
  },

  /** Alerts (optionally filtered by run) */
  async getAlerts(runId?: string): Promise<Alert[]> {
    const qs = runId ? `?runId=${encodeURIComponent(runId)}` : "";
    return request<Alert[]>(`/api/alerts${qs}`);
  },

  /** Acknowledge an alert */
  async acknowledgeAlert(id: string): Promise<void> {
    await request<void>(`/api/alerts/${encodeURIComponent(id)}/ack`, { method: "POST" });
  },
};

/**
 * Stream real-time events for a run via SSE.
 * Yields parsed JSON payloads for each `event:` type.
 * Returns a controller you can `.close()` to tear down.
 */
export function streamRunEvents(
  runId: string,
  onEvent: (evt: { type: string; data: unknown }) => void,
): { close: () => void; ready: Promise<EventSource> } {
  const url = `${base()}/api/runs/${encodeURIComponent(runId)}/events`;
  const evtSource = new EventSource(url);

  evtSource.onmessage = (ev: MessageEvent) => {
    onEvent({ type: "message", data: parseSseData(ev.data) });
  };
  evtSource.onerror = (err: unknown) => {
    onEvent({ type: "error", data: err });
  };

  return {
    close: () => evtSource.close(),
    ready: Promise.resolve(evtSource),
  };
}

/**
 * Generic SSE hook target — consumes `data:` lines and calls back per event.
 * Exposes a `close()` controller.
 */
export function createSSEStream(
  url: string,
  onEvent: (evt: { type: string; data: unknown }) => void,
): { close: () => void; ready: Promise<EventSource> } {
  const evtSource = new EventSource(url);
  evtSource.onmessage = (ev: MessageEvent) => {
    onEvent({ type: "message", data: parseSseData(ev.data) });
  };
  evtSource.onerror = (err: unknown) => {
    onEvent({ type: "error", data: err });
  };
  return {
    close: () => evtSource.close(),
    ready: Promise.resolve(evtSource),
  };
}

export { ApiError };
