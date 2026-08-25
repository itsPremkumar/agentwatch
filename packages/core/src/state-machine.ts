/**
 * @agentwatch/core — agent state machine
 *
 * A per-run finite state machine that drives the agent lifecycle:
 *
 *   CREATED → RUNNING → CHECKPOINTED → RECOVERED → COMPLETED | FAILED
 *
 * Transitions are validated against {@link STATE_TRANSITIONS}. Invalid
 * transitions throw {@link StateTransitionError}. Each transition emits
 * a typed event through the optional emitter hook.
 */

import { AgentState, AgentStateData, AgentEvent, STATE_TRANSITIONS, StateTransitionError } from './types.js';
import type { RunId } from './types.js';
import type {
  AgentStepEvent,
  CheckpointCreatedEvent,
  RecoveryResumedEvent,
  ToolCallCompletedEvent,
  ToolCallStartedEvent,
} from './events.js';
import { uuidv7 } from './uuid.js';

/** Callback invoked for every event emitted by the state machine. */
export type EventEmitter = (event: AgentEvent) => void | Promise<void>;

/** Options for constructing an {@link AgentStateMachine}. */
export interface StateMachineOptions {
  runId: RunId;
  initialState?: AgentState;
  onEvent?: EventEmitter | undefined;
  autoCheckpointSteps?: number;
}

/**
 * Finite state machine for a single agent run.
 *
 * The machine is created in the `CREATED` state and driven by explicit
 * transition calls. Every transition emits a typed event (if `onEvent`
 * is provided) so the {@link CheckpointManager} — or any external
 * subscriber — can react.
 */
export class AgentStateMachine {
  readonly runId: RunId;
  private state: AgentState;
  private _stepCount = 0;
  private readonly onEvent?: EventEmitter | undefined;
  readonly autoCheckpointSteps: number;

  constructor(options: StateMachineOptions) {
    this.runId = options.runId;
    this.state = options.initialState ?? AgentState.CREATED;
    this.onEvent = options.onEvent;
    this.autoCheckpointSteps = options.autoCheckpointSteps ?? 10;
  }

  /** @returns the current FSM state. */
  get currentState(): AgentState {
    return this.state;
  }

  /** @returns total agent steps recorded so far. */
  get stepCount(): number {
    return this._stepCount;
  }

  /** Whether the next step will trigger an auto-checkpoint. */
  get willAutoCheckpoint(): boolean {
    return (this._stepCount + 1) % this.autoCheckpointSteps === 0;
  }

  /** Emit an event if an emitter is registered. Returns the emitter's promise (if async). */
  private emit(event: AgentEvent): void | Promise<void> {
    return this.onEvent?.(event);
  }

  /**
   * Validate a transition. Throws {@link StateTransitionError} if invalid.
   */
  private assertValidTransition(from: AgentState, to: AgentState): void {
    const allowed = STATE_TRANSITIONS[from];
    if (!allowed.has(to)) {
      throw new StateTransitionError(from, to);
    }
  }

  /**
   * CREATED → RUNNING
   * Optionally seed the run with initial context.
   */
  start(initialState?: AgentStateData): void {
    if (initialState) {
      const event: AgentStepEvent = {
        eventId: uuidv7(),
        runId: this.runId,
        timestamp: Date.now(),
        type: 'agent.step',
        state: AgentState.RUNNING,
        payload: {
          stepNumber: -1,
          action: 'init',
          contextAfter: initialState.context,
        },
      };
      this.emit(event);
    }
    this.assertValidTransition(this.state, AgentState.RUNNING);
    this.state = AgentState.RUNNING;
  }

  /**
   * RUNNING → CHECKPOINTED
   * Emits a CheckpointCreatedEvent. Returns the checkpointId for tracing.
   */
  checkpoint(agentState: AgentStateData): string {
    this.assertValidTransition(this.state, AgentState.CHECKPOINTED);
    const checkpointId = uuidv7();
    this.state = AgentState.CHECKPOINTED;

    const event: CheckpointCreatedEvent = {
      eventId: uuidv7(),
      runId: this.runId,
      timestamp: Date.now(),
      type: 'checkpoint.created',
      state: AgentState.CHECKPOINTED,
      payload: {
        checkpointId,
        todoCount: agentState.todos.length,
        contextKeys: Object.keys(agentState.context),
      },
    };
    this.emit(event);
    return checkpointId;
  }

  /**
   * CHECKPOINTED → RECOVERED
   * Re-entering the lifecycle from a persisted checkpoint.
   */
  recover(checkpointId: string, restoredState: AgentStateData, eventsReplayed = 0): void {
    this.assertValidTransition(this.state, AgentState.RECOVERED);
    this.state = AgentState.RECOVERED;

    const event: RecoveryResumedEvent = {
      eventId: uuidv7(),
      runId: this.runId,
      timestamp: Date.now(),
      type: 'recovery.resumed',
      state: AgentState.RECOVERED,
      payload: {
        checkpointId,
        todoCount: restoredState.todos.length,
        eventReplayed: eventsReplayed,
        fromTimestamp: Date.now(),
      },
    };
    this.emit(event);
  }

  /**
   * RECOVERED → RUNNING | CHECKPOINTED → RUNNING
   * After recovery or checkpoint, resume step execution.
   */
  resume(): void {
    this.assertValidTransition(this.state, AgentState.RUNNING);
    this.state = AgentState.RUNNING;
  }

  /**
   * RUNNING | RECOVERED → COMPLETED
   * Marks the run as finished successfully.
   */
  complete(): void {
    this.assertValidTransition(this.state, AgentState.COMPLETED);
    this.state = AgentState.COMPLETED;
  }

  /**
   * \* → FAILED — terminal failure.
   */
  fail(_error?: string): void {
    this.assertValidTransition(this.state, AgentState.FAILED);
    this.state = AgentState.FAILED;

    const event: AgentStepEvent = {
      eventId: uuidv7(),
      runId: this.runId,
      timestamp: Date.now(),
      type: 'agent.step',
      state: AgentState.FAILED,
      payload: {
        stepNumber: this._stepCount,
        action: 'fail',
      },
    };
    this.emit(event);
  }

  /**
   * Record a single agent step and emit an AgentStepEvent.
   * Incrementally tracks stepCount for auto-checkpoint logic.
   */
  step(action: string, extra?: { todoId?: string; contextBefore?: Record<string, unknown>; contextAfter?: Record<string, unknown> }): void | Promise<void> {
    this._stepCount += 1;

    const event: AgentStepEvent = {
      eventId: uuidv7(),
      runId: this.runId,
      timestamp: Date.now(),
      type: 'agent.step',
      state: this.state,
      payload: {
        stepNumber: this._stepCount,
        action,
        ...(extra ?? {}),
      },
    };
    return this.emit(event);
  }

  /** Record a tool call start and emit a ToolCallStartedEvent. */
  toolCallStarted(toolName: string, toolId: string, args: Record<string, unknown>): void | Promise<void> {
    const event: ToolCallStartedEvent = {
      eventId: uuidv7(),
      runId: this.runId,
      timestamp: Date.now(),
      type: 'tool.call.started',
      state: this.state,
      payload: { toolName, toolId, arguments: args },
    };
    return this.emit(event);
  }

  /** Record a tool call completion and emit a ToolCallCompletedEvent. */
  toolCallCompleted(
    toolId: string,
    success: boolean,
    opts: { result?: string; error?: string; durationMs: number },
  ): void | Promise<void> {
    const event: ToolCallCompletedEvent = {
      eventId: uuidv7(),
      runId: this.runId,
      timestamp: Date.now(),
      type: 'tool.call.completed',
      state: this.state,
      payload: { toolId, success, ...opts },
    };
    return this.emit(event);
  }

  /**
   * Return the current best snapshot of agent state for checkpointing.
   */
  toAgentState(): AgentStateData {
    return {
      context: {},
      todos: [],
      state: { runId: this.runId, state: this.state, stepCount: this._stepCount },
    };
  }
}

/** Re-export for external consumers that need it. */
export { StateTransitionError };
export { AgentState } from './types.js';