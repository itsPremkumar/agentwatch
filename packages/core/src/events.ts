/**
 * @agentwatch/core — agent event types (aligned to shared trace event schema)
 *
 * Concrete event interfaces emitted to the AgentWatch event bus and
 * persisted in the `agent_log` SQLite table. Event type strings use dot-notation
 * to match the canonical schema from packages/trace/src/schema.ts:
 *
 *   checkpoint.created, recovery.resumed, agent.step,
 *   tool.call.started, tool.call.completed
 *
 * Every event carries enough data to reconstruct a full execution trace,
 * including causality context.
 */

import type { AgentEvent, AgentState, RunId } from './types.js';

/**
 * Base interface for all AgentWatch events.
 *
 * `payload` is type-narrowed by each concrete event via the `type` discriminator.
 */
export interface BaseAgentEvent extends AgentEvent {
  readonly type: string;
  readonly runId: RunId;
  readonly timestamp: number;
  readonly state: AgentState;
}

/**
 * Emitted after a checkpoint has been successfully persisted to SQLite.
 *
 * @field checkpointId  - The UUID returned by CheckpointManager.create()
 * @field todoCount     - Number of pending todos at checkpoint time
 * @field contextKeys   - Top-level keys of the agent context snapshot
 */
export interface CheckpointCreatedEvent extends BaseAgentEvent {
  readonly type: 'checkpoint.created';
  readonly payload: {
    checkpointId: string;
    todoCount: number;
    contextKeys: string[];
  };
}

/**
 * Emitted when an agent resumes from a prior checkpoint.
 *
 * @field checkpointId  - ID of the checkpoint being recovered from
 * @field todoCount     - Number of pending todos restored
 * @field eventReplayed - Number of events replayed during recovery
 * @field fromTimestamp - Original checkpoint timestamp (ms epoch)
 */
export interface RecoveryResumedEvent extends BaseAgentEvent {
  readonly type: 'recovery.resumed';
  readonly payload: {
    checkpointId: string;
    todoCount: number;
    eventReplayed: number;
    fromTimestamp: number;
  };
}

/**
 * Emitted on each agent step / decision boundary.
 *
 * @field stepNumber    - 0-based step index within the run
 * @field action        - Human-readable action being taken
 * @field todoId        - Optional todo driving this step
 * @field contextBefore - Optional context snapshot before the step
 * @field contextAfter  - Optional context snapshot after the step
 */
export interface AgentStepEvent extends BaseAgentEvent {
  readonly type: 'agent.step';
  readonly payload: {
    stepNumber: number;
    action: string;
    todoId?: string;
    contextBefore?: Record<string, unknown>;
    contextAfter?: Record<string, unknown>;
  };
}

/**
 * Emitted when an agent invokes a tool.
 *
 * @field toolName  - Name of the tool invoked
 * @field toolId    - Unique identifier for this tool-call instance
 * @field arguments - The arguments passed to the tool
 */
export interface ToolCallStartedEvent extends BaseAgentEvent {
  readonly type: 'tool.call.started';
  readonly payload: {
    toolName: string;
    toolId: string;
    arguments: Record<string, unknown>;
  };
}

/**
 * Emitted when a tool call completes (success or error).
 *
 * @field toolId     - Must match the ToolCallStartedEvent
 * @field success    - Whether the tool returned without error
 * @field result     - Truncated result (stringified, capped at 4 KB)
 * @field error      - Error message if success === false
 * @field durationMs - Wall-clock duration of the tool call
 */
export interface ToolCallCompletedEvent extends BaseAgentEvent {
  readonly type: 'tool.call.completed';
  readonly payload: {
    toolId: string;
    success: boolean;
    result?: string;
    error?: string;
    durationMs: number;
  };
}

/** Union of all concrete event types. */
export type AgentEventType =
  | CheckpointCreatedEvent
  | RecoveryResumedEvent
  | AgentStepEvent
  | ToolCallStartedEvent
  | ToolCallCompletedEvent;

/** Type guard for checkpoint.created events. */
export function isCheckpointCreatedEvent(event: AgentEvent): event is CheckpointCreatedEvent {
  return event.type === 'checkpoint.created';
}

/** Type guard for recovery.resumed events. */
export function isRecoveryResumedEvent(event: AgentEvent): event is RecoveryResumedEvent {
  return event.type === 'recovery.resumed';
}

/** Type guard for agent.step events. */
export function isAgentStepEvent(event: AgentEvent): event is AgentStepEvent {
  return event.type === 'agent.step';
}

/** Type guard for tool.call.started events. */
export function isToolCallStartedEvent(event: AgentEvent): event is ToolCallStartedEvent {
  return event.type === 'tool.call.started';
}

/** Type guard for tool.call.completed events. */
export function isToolCallCompletedEvent(event: AgentEvent): event is ToolCallCompletedEvent {
  return event.type === 'tool.call.completed';
}

/** Re-export for barrel consumers. */
export type { AgentEvent, RunId };
