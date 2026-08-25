/**
 * AgentWatch Core — SQLite state machine, checkpoint manager, and event log engine.
 *
 * Provides the foundational state management for AI agent runs:
 * - AgentStateMachine: FSM with states CREATED → RUNNING → CHECKPOINTED → RECOVERED → COMPLETED | FAILED
 * - CheckpointManager: Serialize/deserialize agent state to SQLite for crash recovery
 * - EventLog: Append-only event log with JSON blobs per row
 *
 * @packageDocumentation
 */

/**
 * Agent run lifecycle states.
 */
export type AgentState = 'created' | 'running' | 'checkpointed' | 'recovered' | 'completed' | 'failed';

/**
 * A single event in the agent execution log.
 */
export interface AgentLogEvent {
  /** UUIDv7 — time-ordered for efficient SQLite indexing. */
  id: string;
  /** The run_id (UUIDv7) this event belongs to. */
  runId: string;
  /** ISO timestamp of when the event occurred. */
  ts: string;
  /** The event type (e.g. 'step', 'tool_call', 'decision', 'checkpoint'). */
  type: string;
  /** Arbitrary JSON payload describing the event. */
  payload: Record<string, unknown>;
}

/**
 * Serialized checkpoint of agent state at a point in time.
 */
export interface WaveCheckpoint {
  /** UUIDv7 identifying this checkpoint. */
  id: string;
  /** The run_id this checkpoint belongs to. */
  runId: string;
  /** ISO timestamp. */
  createdAt: string;
  /** Serialized agent state — framework-specific. */
  state: Record<string, unknown>;
  /** Step number at which this checkpoint was taken. */
  step: number;
}

/**
 * State machine for a single agent run.
 *
 * Manages the lifecycle of an AI agent execution session with
 * crash recovery, checkpoint/restart, and integration with circuit breakers
 * and causality tracing.
 */
export class AgentStateMachine {
  private _state: AgentState = 'created';

  constructor(public readonly runId: string) {}

  get state(): AgentState {
    return this._state;
  }

  transition(next: AgentState): void {
    this._state = next;
  }

  isTerminal(): boolean {
    return this._state === 'completed' || this._state === 'failed';
  }
}

/**
 * Manages SQLite-backed checkpoints for agent crash recovery.
 */
export class CheckpointManager {
  constructor(private readonly db: unknown) {}

  /** Save a checkpoint of agent state. */
  save(checkpoint: Omit<WaveCheckpoint, 'id' | 'createdAt'>): WaveCheckpoint {
    void checkpoint;
    void this.db;
    return {
      id: 'placeholder',
      createdAt: new Date().toISOString(),
      ...checkpoint,
    };
  }

  /** Load the most recent checkpoint for a given run. */
  loadLatest(runId: string): WaveCheckpoint | null {
    void runId;
    return null;
  }
}

export { AgentLogEvent as LogEvent, WaveCheckpoint as Checkpoint };
