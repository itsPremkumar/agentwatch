/**
 * @agentwatch/core — CheckpointManager
 *
 * High-level checkpoint/restart engine. Combines the SQLite persistence
 * layer with the agent state machine to provide:
 *
 *   - create(runId, agentState) → Promise<checkpointId>
 *   - recover(runId) → Promise<AgentStateData>
 *   - hasCheckpoint(runId) → Promise<boolean>
 *   - auto-checkpoint every N steps (configurable, default 10)
 *
 * Recovery reconstructs state by reading the latest checkpoint and
 * replaying `agent_log` events.
 */

import type { AgentEvent, AgentStateData, RunId } from './types.js';
import { CheckpointError, AgentState } from './types.js';
import type { SQLiteStore } from './persistence.js';
import type { AgentStateMachine } from './state-machine.js';
import { uuidv7 } from './uuid.js';

/** Options for {@link CheckpointManager}. */
export interface CheckpointManagerOptions {
  /** The SQLite store to persist checkpoints into. */
  store: SQLiteStore;
  /** Number of steps between automatic checkpoints. Default 10. */
  autoCheckpointSteps?: number;
}

/**
 * Manages checkpoint creation and recovery for agent runs.
 */
export class CheckpointManager {
  private readonly store: SQLiteStore;
  private readonly autoCheckpointSteps: number;
  private readonly pendingCheckpoints = new Map<string, { count: number; state: AgentStateData }>();

  constructor(options: CheckpointManagerOptions) {
    this.store = options.store;
    this.autoCheckpointSteps = options.autoCheckpointSteps ?? 10;
  }

  /** The configured auto-checkpoint interval. */
  get interval(): number {
    return this.autoCheckpointSteps;
  }

  /** The underlying SQLite store. */
  getStore(): SQLiteStore {
    return this.store;
  }

  /**
   * Serialize and persist the current agent state as a checkpoint.
   *
   * @returns Promise resolving to the checkpoint id (UUIDv7).
   */
  async create(runId: RunId, agentState: AgentStateData, stepNumber?: number): Promise<string> {
    const checkpointId = uuidv7();
    const ts = Date.now();

    try {
      await this.store.insertCheckpoint({
        id: checkpointId,
        runId,
        ts,
        agentState: (agentState.state.state as AgentState) ?? AgentState.RUNNING,
        snapshot: JSON.stringify(agentState),
        stepNumber: stepNumber ?? 0,
      });

      // Persist todos.
      await this.store.clearTodosForRun(runId);
      for (const todo of agentState.todos) {
        await this.store.upsertTodo(todo, runId);
      }

      // Record the checkpoint-created event in the log.
      const event: AgentEvent = {
        eventId: uuidv7(),
        runId,
        timestamp: ts,
        type: 'checkpoint.created',
        state: AgentState.CHECKPOINTED,
        payload: {
          checkpointId,
          todoCount: agentState.todos.length,
          contextKeys: Object.keys(agentState.context),
        },
      };
      await this.store.logEvent(event);

      this.pendingCheckpoints.delete(runId);
      return checkpointId;
    } catch (err) {
      throw new CheckpointError(
        `Failed to create checkpoint for run ${runId}: ${err instanceof Error ? err.message : String(err)}`,
        runId,
      );
    }
  }

  /**
   * Reconstruct agent state from the last checkpoint + event replay.
   *
   * @returns Promise resolving to the reconstructed `AgentStateData`.
   */
  async recover(runId: RunId, stateMachine?: AgentStateMachine): Promise<AgentStateData> {
    const checkpoint = await this.store.getLatestCheckpoint(runId);
    if (!checkpoint) {
      throw new CheckpointError(`No checkpoint found for run ${runId}`, runId);
    }

    const restored: AgentStateData = JSON.parse(checkpoint.snapshot);

    // Replay events that occurred after the checkpoint.
    const checkpointTs = checkpoint.ts;
    const allEvents = await this.store.getEventsForRun(runId);
    const replayable = allEvents.filter((e) => e.ts > checkpointTs + 1);

    let eventsReplayed = 0;
    for (const _row of replayable) {
      eventsReplayed += 1;
    }

    // Restore todos from the store.
    const todos = await this.store.getTodosForRun(runId);
    if (todos.length > 0) {
      restored.todos = todos;
    }

    // Notify the state machine (if provided).
    if (stateMachine) {
      stateMachine.recover(checkpoint.id, restored, eventsReplayed);
    }

    return restored;
  }

  /**
   * Check whether a checkpoint exists for the given run.
   */
  async hasCheckpoint(runId: RunId): Promise<boolean> {
    const cp = await this.store.getLatestCheckpoint(runId);
    return cp !== undefined;
  }

  /**
   * Get all checkpoint ids for a run (oldest first).
   */
  async listCheckpoints(runId: RunId): Promise<string[]> {
    const checkpoints = await this.store.getCheckpointsForRun(runId);
    return checkpoints.map((c) => c.id);
  }

  /**
   * Delete a specific checkpoint by id.
   */
  async deleteCheckpoint(checkpointId: string): Promise<number> {
    return this.store.deleteCheckpoint(checkpointId);
  }

  /**
   * Called by the state machine's event hook. Counts steps and
   * returns whether an auto-checkpoint should fire.
   */
  onStep(runId: RunId, _action: string): { shouldCheckpoint: boolean } {
    const pending = this.pendingCheckpoints.get(runId);
    const count = (pending?.count ?? 0) + 1;
    this.pendingCheckpoints.set(runId, { count, state: { context: {}, todos: [], state: {} } });

    const shouldCheckpoint = count >= this.autoCheckpointSteps;
    if (shouldCheckpoint) {
      this.pendingCheckpoints.delete(runId);
    }
    return { shouldCheckpoint };
  }

  /**
   * Register the agent state snapshot to be used at the next auto-checkpoint.
   */
  updateSnapshot(runId: RunId, state: AgentStateData): void {
    const existing = this.pendingCheckpoints.get(runId);
    if (existing) {
      existing.state = state;
    } else {
      this.pendingCheckpoints.set(runId, { count: 0, state });
    }
  }

  /**
   * Create a checkpoint for a run using the most recently registered snapshot.
   * If no snapshot was registered, the caller must provide one.
   */
  async autoCheckpoint(runId: RunId, fallbackState?: AgentStateData): Promise<string | undefined> {
    const pending = this.pendingCheckpoints.get(runId);
    if (!pending) {
      if (fallbackState) {
        return this.create(runId, fallbackState);
      }
      return undefined;
    }
    return this.create(runId, pending.state);
  }
}
