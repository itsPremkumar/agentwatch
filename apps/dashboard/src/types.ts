/**
 * Shared type definitions for the AgentWatch dashboard.
 * These represent the data shapes exchanged with the backend API
 * and SSE event streams.
 */

// ============== Agent / Run Types ==============

export type RunStatus = 'created' | 'running' | 'checkpointed' | 'recovered' | 'completed' | 'failed';

export interface AgentRun {
  runId: string;
  agentName: string;
  status: RunStatus;
  createdAt: number;       // epoch ms
  startedAt?: number;
  endedAt?: number;
  currentStep: number;
  maxSteps: number;
  cost: number;            // USD
  budget: number;          // USD
  lastTool?: string;
  lastError?: string;
}

// ============== Log Event Types ==============

export type LogLevel = 'info' | 'warn' | 'error' | 'debug';

export interface LogEvent {
  runId: string;
  timestamp: number;
  level: LogLevel;
  message: string;
  tool?: string;
  data?: Record<string, unknown>;
}

// ============== Checkpoint Types ==============

export type CheckpointState = 'pending' | 'active' | 'completed' | 'failed';

export interface Checkpoint {
  id: string;
  runId: string;
  step: number;
  timestamp: number;
  status: CheckpointState;
  summary: string;
  stateSize: number; // bytes
}

// ============== Alert Types ==============

export type AlertSeverity = 'info' | 'warning' | 'critical';

export type AlertType =
  | 'loop_detected'
  | 'cost_exceeded'
  | 'step_budget_exceeded'
  | 'timeout'
  | 'agent_crashed';

export interface Alert {
  id: string;
  runId: string;
  type: AlertType;
  severity: AlertSeverity;
  message: string;
  timestamp: number;
  acknowledged: boolean;
  detail?: Record<string, unknown>;
}

// ============== SSE Event Types ==============

export type SSEEventType =
  | 'agent-run-created'
  | 'agent-run-updated'
  | 'agent-run-deleted'
  | 'log-event'
  | 'checkpoint-created'
  | 'alert-created'
  | 'alert-acknowledged';

export interface SSEEvent {
  event: SSEEventType;
  data: unknown;
}

// ============== API Response Types ==============

export interface AgentRunListResponse {
  runs: AgentRun[];
  total: number;
}

export interface AgentRunDetailResponse {
  run: AgentRun;
}

export interface RunLogsResponse {
  logs: LogEvent[];
}

export interface RunCheckpointsResponse {
  checkpoints: Checkpoint[];
}

export interface RunAlertsResponse {
  alerts: Alert[];
}
