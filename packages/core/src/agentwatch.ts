/**
 * @agentwatch/core — AgentWatch facade
 *
 * High-level convenience class that wires together the state machine,
 * SQLite persistence, and checkpoint manager into a single ergonomic API.
 *
 * Usage:
 *
 *   const watch = await AgentWatch.create({ dbPath: './watch.db' });
 *   const run = watch.start({ agentName: 'my-agent' });
 *   await watch.checkpoint(run.runId, { context: {}, todos: [], state: {} });
 *   const recovered = await watch.recover(run.runId);
 *   watch.complete(run.runId);
 */

import { AgentStateMachine } from './state-machine.js';
import { CheckpointManager } from './checkpoint.js';
import { SQLiteStore } from './persistence.js';
import { uuidv7 } from './uuid.js';
import { AgentState } from './types.js';
import type { AgentStateData, RunId } from './types.js';
export { AgentState } from './types.js';

/** Options for {@link AgentWatch}. */
export interface AgentWatchConfig {
  /** Path to the SQLite database file (`:memory:` for in-memory). */
  dbPath: string;
  /** Steps between automatic checkpoints. Default 10. */
  autoCheckpointSteps?: number;
  /** Enable WAL mode. Default true. */
  wal?: boolean;
}

/** Result of {@link AgentWatch.start}. */
export interface StartedRun {
  runId: RunId;
  startedAt: number;
}

/** In-memory registry of active runs. */
interface ActiveRun {
  stateMachine: AgentStateMachine;
  manager: CheckpointManager;
  agentState: AgentStateData;
}

/**
 * High-level facade combining state machine, persistence, and checkpoint
 * manager. One `AgentWatch` instance manages multiple concurrent runs.
 */
export class AgentWatch {
  private readonly store: SQLiteStore;
  private readonly autoCheckpointSteps: number;
  private readonly runs = new Map<RunId, ActiveRun>();
  private initialized = false;

  private constructor(config: AgentWatchConfig) {
    this.store = new SQLiteStore({ dbPath: config.dbPath, wal: config.wal ?? true });
    this.autoCheckpointSteps = config.autoCheckpointSteps ?? 10;
  }

  /**
   * Factory: create and initialize the AgentWatch instance (async DDL).
   */
  static async create(config: AgentWatchConfig): Promise<AgentWatch> {
    const watch = new AgentWatch(config);
    await watch.store.init();
    watch.initialized = true;
    return watch;
  }

  /**
   * Lazy-initialize the store (for callers who construct directly).
   */
  private async ensureInit(): Promise<void> {
    if (!this.initialized) {
      await this.store.init();
      this.initialized = true;
    }
  }

  /** Return the underlying SQLite store. */
  getStore(): SQLiteStore {
    return this.store;
  }

  /**
   * Start a new agent run.
   *
   * Creates a `CREATED` → `RUNNING` state machine, a `CheckpointManager`,
   * and returns the new run id.
   */
  start(initialContext?: Record<string, unknown>): StartedRun {
    const runId = uuidv7() as RunId;
    const stateMachine = new AgentStateMachine({
      runId,
      autoCheckpointSteps: this.autoCheckpointSteps,
      onEvent: async (event) => {
        await this.store.logEvent(event);

        const run = this.runs.get(runId);
        if (!run) return;

        // Auto-checkpoint on step threshold.
        if (event.type === 'agent.step') {
          const result = run.manager.onStep(runId, (event as { payload: { action?: string } }).payload.action ?? 'step');
          if (result.shouldCheckpoint) {
            const checkpointId = await run.manager.autoCheckpoint(runId, run.agentState);
            if (checkpointId) {
              // Emit a checkpoint-created event.
              await this.store.logEvent({
                eventId: uuidv7(),
                runId,
                timestamp: Date.now(),
                type: 'checkpoint.created',
                state: stateMachine.currentState,
                payload: {
                  checkpointId,
                  todoCount: run.agentState.todos.length,
                  contextKeys: Object.keys(run.agentState.context),
                },
              });
            }
          }
        }
      },
    });

    const manager = new CheckpointManager({
      store: this.store,
      autoCheckpointSteps: this.autoCheckpointSteps,
    });

    stateMachine.start();

    const agentState: AgentStateData = {
      context: initialContext ?? {},
      todos: [],
      state: { runId, state: stateMachine.currentState, stepCount: 0 },
    };

    this.runs.set(runId, { stateMachine, manager, agentState });

    return { runId, startedAt: Date.now() };
  }

  /**
   * Record a step on a running agent.
   */
  step(runId: RunId, action: string): void {
    const run = this.runs.get(runId);
    if (!run) throw new Error(`Run ${runId} not found`);
    run.agentState.state = { runId, state: run.stateMachine.currentState, stepCount: run.stateMachine.stepCount };
    run.stateMachine.step(action);
  }

  /**
   * Persist a checkpoint for a run.
   * Returns a Promise resolving to the checkpoint id.
   */
  async checkpoint(runId: RunId, agentState?: AgentStateData): Promise<string> {
    const run = this.runs.get(runId);
    if (!run) throw new Error(`Run ${runId} not found`);

    const state = agentState ?? { ...run.agentState };
    run.stateMachine.checkpoint(state);
    const checkpointId = await run.manager.create(runId, state, run.stateMachine.stepCount);
    run.agentState = state;
    return checkpointId;
  }

  /**
   * Recover an agent run from its last checkpoint.
   *
   * If the run is already active in memory, updates that instance.
   * Otherwise creates a new state machine seeded from the checkpoint.
   *
   * @returns Promise resolving to the reconstructed AgentStateData.
   */
  async recover(runId: RunId): Promise<AgentStateData> {
    await this.ensureInit();

    const existing = this.runs.get(runId);
    let stateMachine: AgentStateMachine;
    let manager: CheckpointManager;

    if (existing) {
      stateMachine = existing.stateMachine;
      manager = existing.manager;
    } else {
      stateMachine = new AgentStateMachine({
        runId,
        initialState: AgentState.CHECKPOINTED,
        autoCheckpointSteps: this.autoCheckpointSteps,
        onEvent: async (event) => {
          await this.store.logEvent(event);
        },
      });
      manager = new CheckpointManager({
        store: this.store,
        autoCheckpointSteps: this.autoCheckpointSteps,
      });
    }

    const restored = await manager.recover(runId, stateMachine);
    // manager.recover already invoked stateMachine.recover() (if a machine was
    // wired up), which moved CHECKPOINTED → RECOVERED. Resume to RUNNING so the
    // agent can continue step execution without a redundant (invalid) transition.
    if (stateMachine.currentState === AgentState.RECOVERED) {
      stateMachine.resume();
    }

    this.runs.set(runId, {
      stateMachine,
      manager,
      agentState: restored,
    });

    return restored;
  }

  /**
   * Mark a run as completed.
   */
  complete(runId: RunId): void {
    const run = this.runs.get(runId);
    if (!run) throw new Error(`Run ${runId} not found`);
    run.stateMachine.complete();
    run.agentState.state = { runId, state: AgentState.COMPLETED, stepCount: run.stateMachine.stepCount };
  }

  /**
   * Mark a run as failed.
   */
  fail(runId: RunId, error?: string): void {
    const run = this.runs.get(runId);
    if (!run) throw new Error(`Run ${runId} not found`);
    run.stateMachine.fail(error);
    run.agentState.state = { runId, state: AgentState.FAILED, stepCount: run.stateMachine.stepCount };
  }

  /**
   * Close all resources (database connection).
   */
  async close(): Promise<void> {
    await this.store.close();
  }

  /**
   * Get the current state machine for a run (if active).
   */
  getStateMachine(runId: RunId): AgentStateMachine | undefined {
    return this.runs.get(runId)?.stateMachine;
  }

  /**
   * Get the current agent state snapshot for a run.
   */
  getAgentState(runId: RunId): AgentStateData | undefined {
    return this.runs.get(runId)?.agentState;
  }
}
