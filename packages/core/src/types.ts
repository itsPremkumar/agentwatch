/**
 * @agentwatch/core — shared type definitions
 *
 * Core domain types for the AgentWatch observability platform:
 * agent state machine, todos, events, and checkpoint data.
 */

/**
 * UUIDv7 run identifier. Time-ordered (lexicographic sort ≈ chronological
 * order), 36 chars in canonical hyphenated form.
 */
export type RunId = string & { readonly __runIdBrand: unique symbol };

/**
 * Finite-state-machine states for a single agent run.
 *
 *   CREATED → RUNNING → CHECKPOINTED → RECOVERED → COMPLETED | FAILED
 */
export enum AgentState {
  CREATED = 'CREATED',
  RUNNING = 'RUNNING',
  CHECKPOINTED = 'CHECKPOINTED',
  RECOVERED = 'RECOVERED',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}

/**
 * Valid state-machine transitions. The key is the current state, the value
 * is the set of states reachable in a single transition.
 */
export const STATE_TRANSITIONS: Record<AgentState, ReadonlySet<AgentState>> = {
  [AgentState.CREATED]: new Set<AgentState>([AgentState.RUNNING, AgentState.FAILED]),
  [AgentState.RUNNING]: new Set<AgentState>([
    AgentState.CHECKPOINTED,
    AgentState.COMPLETED,
    AgentState.FAILED,
  ]),
  [AgentState.CHECKPOINTED]: new Set<AgentState>([AgentState.RECOVERED, AgentState.FAILED]),
  [AgentState.RECOVERED]: new Set<AgentState>([
    AgentState.RUNNING,
    AgentState.COMPLETED,
    AgentState.FAILED,
  ]),
  [AgentState.COMPLETED]: new Set<AgentState>([AgentState.FAILED]),
  [AgentState.FAILED]: new Set<AgentState>(),
};

/** A single pending step awaiting execution. */
export interface Todo {
  /** Stable identifier for the todo (caller-defined or UUID-derived). */
  id: string;
  /** Human-readable description. */
  description: string;
  /** ISO-8601 timestamp when the todo was enqueued. */
  enqueuedAt: string;
  /** ISO-8601 timestamp when the todo started being processed, if any. */
  startedAt?: string;
  /** ISO-8601 timestamp when the todo completed/failed, if any. */
  completedAt?: string;
  /** Result status once the todo is done. */
  status: 'pending' | 'running' | 'done' | 'failed';
  /** Arbitrary caller-supplied metadata. */
  metadata?: Record<string, unknown>;
}

/** Serialized agent state — the payload persisted at each checkpoint. */
export interface AgentStateData {
  /** Application-defined agent context (prompt state, memory, etc.). */
  context: Record<string, unknown>;
  /** Pending todos at checkpoint time. */
  todos: Todo[];
  /** Opaque agent-internal state blob (e.g. framework memory) — kept verbatim. */
  state: Record<string, unknown>;
}

/** Base interface for every event logged to `agent_log`. */
export interface AgentEvent {
  /** Unique event identifier (UUIDv7). */
  eventId: string;
  /** Run this event belongs to. */
  runId: RunId;
  /** ISO-8601 timestamp when the event was emitted. */
  timestamp: number;
  /** Event discriminator — the concrete event type name. */
  type: string;
  /** Agent state at the time the event was emitted. */
  state: AgentState;
  /** Event payload (type-specific). */
  payload: Record<string, unknown>;
}

/** Error thrown when an invalid state-machine transition is requested. */
export class StateTransitionError extends Error {
  constructor(
    public readonly from: AgentState,
    public readonly to: AgentState,
  ) {
    super(
      `Invalid state transition: ${AgentState[from]} → ${AgentState[to]}. ` +
        `Valid transitions from ${AgentState[from]}: ` +
        Array.from(STATE_TRANSITIONS[from])
          .map((s) => AgentState[s])
          .join(', '),
    );
    this.name = 'StateTransitionError';
    Object.setPrototypeOf(this, StateTransitionError.prototype);
  }
}

/** Error thrown when checkpointing or recovery fails. */
export class CheckpointError extends Error {
  constructor(message: string, public readonly runId?: RunId) {
    super(message);
    this.name = 'CheckpointError';
    Object.setPrototypeOf(this, CheckpointError.prototype);
  }
}
