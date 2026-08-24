/**
 * @agentwatch/core — SQLite state machine + checkpoint/restart engine.
 *
 * State model: CREATED → RUNNING → CHECKPOINTED → RECOVERED → COMPLETED | FAILED
 * Each run_id is a UUIDv7. Recovery reads the last checkpoint + replays the agent_log.
 *
 * Persistence uses the Node.js built-in `node:sqlite` (DatabaseSync),
 * no native module compilation required.
 */

import type { DatabaseSync as NodeSqliteDb } from "node:sqlite";

export type RunState = "created" | "running" | "checkpointed" | "recovered" | "completed" | "failed";

export interface AgentState {
  /** UUIDv7 run identifier */
  runId: string;
  /** Current FSM state */
  state: RunState;
  /** Arbitrary serialized agent state (messages, scratchpad, etc.) */
  data: Record<string, unknown>;
  /** Monotonic step counter within this run */
  step: number;
  /** Wall-clock start iso */
  startedAt: string;
  /** Wall-clock end iso */
  endedAt: string | null;
  /** Cumulative token usage { input, output, cache_read, cache_write, cost } */
  usage: Record<string, number>;
}

/** Event envelope written to agent_log. */
export interface AgentEvent {
  runId: string;
  step: number;
  timestamp: number;
  /** Event type / discriminator */
  type: string;
  /** Event payload (JSON-serialisable) */
  data: Record<string, unknown>;
}

/** Circuit breaker consumption interface — core emits events that breakers inspect. */
export interface CircuitBreakerContext {
  recordToolCall: (event: {
    runId: string;
    name: string;
    step: number;
    tokens?: number;
    cost?: number;
    durationMs?: number;
  }) => void;
  recordStep: (event: { runId: string; step: number }) => void;
  checkAll: (
    runId: string,
    step: number,
    budget?: number,
  ) => CircuitBreakerResult;
}

export interface CircuitBreakerResult {
  tripped: boolean;
  reason: string | null;
  kind: "loop" | "cost" | "step" | "timeout" | null;
}

export interface CheckpointManager {
  create(runId: string, agentState: AgentState): string;
  recover(runId: string): AgentState | null;
  hasCheckpoint(runId: string): boolean;
  list(runId: string): string[];
  delete(runId: string): void;
}

/** The concrete state machine implementation (class). Import from @agentwatch/core. */
export type SqliteDb = NodeSqliteDb;
export { SqliteCheckpointManager, openDb, AgentStateMachine } from "./state-machine.js";
