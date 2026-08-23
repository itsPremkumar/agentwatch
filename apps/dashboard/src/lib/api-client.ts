/**
 * API client for AgentWatch backend.
 * Wraps REST endpoints and SSE streams with typed responses.
 */

import type {
  AgentRun,
  AgentRunDetailResponse,
  AgentRunListResponse,
  Checkpoint,
  LogEvent,
  RunAlertsResponse,
  RunCheckpointsResponse,
  RunLogsResponse,
  Alert,
} from '../types.js';

const DEFAULT_BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8080';

export class AgentWatchAPI {
  private readonly baseUrl: string;

  constructor(baseUrl?: string) {
    this.baseUrl = baseUrl ?? DEFAULT_BASE_URL;
  }

  // ============== REST Endpoints ==============

  async fetchAgentRuns(): Promise<AgentRun[]> {
    const res = await fetch(`${this.baseUrl}/api/runs`);
    if (!res.ok) throw new Error(`Failed to fetch runs: ${res.status}`);
    const data: AgentRunListResponse = await res.json();
    return data.runs;
  }

  async fetchAgentRun(runId: string): Promise<AgentRun> {
    const res = await fetch(`${this.baseUrl}/api/runs/${runId}`);
    if (!res.ok) throw new Error(`Failed to fetch run ${runId}: ${res.status}`);
    const data: AgentRunDetailResponse = await res.json();
    return data.run;
  }

  async fetchRunLogs(runId: string, limit: number = 100): Promise<LogEvent[]> {
    const res = await fetch(`${this.baseUrl}/api/runs/${runId}/logs?limit=${limit}`);
    if (!res.ok) throw new Error(`Failed to fetch logs: ${res.status}`);
    const data: RunLogsResponse = await res.json();
    return data.logs;
  }

  async fetchRunCheckpoints(runId: string): Promise<Checkpoint[]> {
    const res = await fetch(`${this.baseUrl}/api/runs/${runId}/checkpoints`);
    if (!res.ok) throw new Error(`Failed to fetch checkpoints: ${res.status}`);
    const data: RunCheckpointsResponse = await res.json();
    return data.checkpoints;
  }

  async fetchRunAlerts(runId: string): Promise<Alert[]> {
    const res = await fetch(`${this.baseUrl}/api/runs/${runId}/alerts`);
    if (!res.ok) throw new Error(`Failed to fetch alerts: ${res.status}`);
    const data: RunAlertsResponse = await res.json();
    return data.alerts;
  }

  async acknowledgeAlert(alertId: string): Promise<void> {
    const res = await fetch(`${this.baseUrl}/api/alerts/${alertId}/acknowledge`, {
      method: 'POST',
    });
    if (!res.ok) throw new Error(`Failed to acknowledge alert: ${res.status}`);
  }

  // ============== SSE Stream ==============

  /**
   * Connects to the SSE event stream. The onEvent callback
   * receives each parsed event.
   */
  connectSSE(onEvent: (event: MessageEvent) => void): EventSource {
    const es = new EventSource(`${this.baseUrl}/api/events`);
    es.onmessage = onEvent;
    return es;
  }
}

export const api = new AgentWatchAPI();
