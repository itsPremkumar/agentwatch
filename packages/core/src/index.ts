/**
 * @agentwatch/core — barrel exports
 *
 * Import everything from `@agentwatch/core` (or `./index.js`).
 */

// --- Types ---
export {
  AgentState,
  STATE_TRANSITIONS,
  StateTransitionError,
  CheckpointError,
} from './types.js';
export type {
  RunId,
  AgentStateData,
  Todo,
  AgentEvent,
} from './types.js';

// --- UUID ---
export { uuidv7, isUuidV7 } from './uuid.js';

// --- Events ---
export type {
  AgentStepEvent,
  CheckpointCreatedEvent,
  RecoveryResumedEvent,
  ToolCallStartedEvent,
  ToolCallCompletedEvent,
  AgentEventType,
  BaseAgentEvent,
} from './events.js';
export {
  isAgentStepEvent,
  isCheckpointCreatedEvent,
  isRecoveryResumedEvent,
  isToolCallCompletedEvent,
  isToolCallStartedEvent,
} from './events.js';

// --- Persistence ---
export { SQLiteStore } from './persistence.js';
export type { StoreOptions, CheckpointRow, LogRow } from './persistence.js';

// --- State Machine ---
export { AgentStateMachine } from './state-machine.js';
export type {
  StateMachineOptions,
  EventEmitter,
} from './state-machine.js';

// --- Checkpoint Manager ---
export { CheckpointManager } from './checkpoint.js';
export type {
  CheckpointManagerOptions,
} from './checkpoint.js';

// --- Convenience ---
export type { AgentWatchConfig } from './agentwatch.js';
export { AgentWatch } from './agentwatch.js';
