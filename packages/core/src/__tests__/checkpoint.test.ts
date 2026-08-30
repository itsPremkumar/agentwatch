/**
 * Tests for CheckpointManager.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { CheckpointManager } from '../checkpoint.js';
import { SQLiteStore } from '../persistence.js';
import { AgentStateMachine } from '../state-machine.js';
import { AgentState } from '../types.js';
import { uuidv7 } from '../uuid.js';
import { CheckpointError } from '../types.js';
import type { AgentStateData, AgentEvent } from '../types.js';

const makeManager = (store: SQLiteStore, autoSteps = 10) =>
  new CheckpointManager({ store, autoCheckpointSteps: autoSteps });

describe('CheckpointManager', () => {
  let store: SQLiteStore;
  let manager: CheckpointManager;

  beforeAll(() => {
    store = new SQLiteStore({ dbPath: ':memory:', wal: false });
    store.init();
  });

  afterAll(() => {
    store.close();
  });

  const makeState = (ctx: Record<string, unknown> = {}, todos = []): AgentStateData => ({
    context: ctx,
    todos,
    state: { stepCount: 0, state: AgentState.RUNNING },
  });

  beforeEach(() => {
    manager = makeManager(store);
  });

  describe('create()', () => {
    it('persists a checkpoint and returns a UUIDv7 id', async () => {
      const runId = uuidv7() as ReturnType<typeof uuidv7>;
      const id = await manager.create(runId, makeState({ agent: 'test' }));
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    });

    it('the checkpoint can be retrieved from the store', async () => {
      const runId = uuidv7() as ReturnType<typeof uuidv7>;
      const state = makeState({ key: 'value' }, [
        { id: 't1', description: 'todo 1', enqueuedAt: '2024-01-01T00:00:00Z', status: 'pending' },
      ]);
      const id = await manager.create(runId, state);

      const latest = await store.getLatestCheckpoint(runId);
      expect(latest).toBeDefined();
      expect(latest!.id).toBe(id);
      const restored = JSON.parse(latest!.snapshot);
      expect(restored.context).toEqual({ key: 'value' });
      expect(restored.todos).toHaveLength(1);

      // Todos should also be persisted
      const todos = await store.getTodosForRun(runId);
      expect(todos).toHaveLength(1);
      expect(todos[0]!.id).toBe('t1');
    });

    it('creates a checkpoint_created event in the log', async () => {
      const runId = uuidv7() as ReturnType<typeof uuidv7>;
      await manager.create(runId, makeState({ x: 1 }));
      const events = await store.getEventsForRun(runId);
      const cpEvents = events.filter((e) => e.type === 'checkpoint.created');
      expect(cpEvents).toHaveLength(1);
    });

    it('throws CheckpointError on failure', async () => {
      // Use a store that's been closed to trigger an error
      const closedStore = new SQLiteStore({ dbPath: ':memory:', wal: false });
      closedStore.init();
      closedStore.close();
      const badManager = new CheckpointManager({ store: closedStore });
      const runId = uuidv7() as ReturnType<typeof uuidv7>;
      await expect(badManager.create(runId, makeState())).rejects.toThrow(CheckpointError);
    });
  });

  describe('hasCheckpoint()', () => {
    it('returns true after a checkpoint is created', async () => {
      const runId = uuidv7() as ReturnType<typeof uuidv7>;
      expect(await manager.hasCheckpoint(runId)).toBe(false);
      await manager.create(runId, makeState());
      expect(await manager.hasCheckpoint(runId)).toBe(true);
    });

    it('returns false for a run with no checkpoints', async () => {
      const runId = uuidv7() as ReturnType<typeof uuidv7>;
      expect(await manager.hasCheckpoint(runId)).toBe(false);
    });
  });

  describe('recover()', () => {
    it('reconstructs agent state from the latest checkpoint', async () => {
      const runId = uuidv7() as ReturnType<typeof uuidv7>;
      const state: AgentStateData = {
        context: { counter: 42, name: 'test-agent' },
        todos: [
          { id: 't1', description: 'task 1', enqueuedAt: '2024-01-01T00:00:00Z', status: 'pending' },
          { id: 't2', description: 'task 2', enqueuedAt: '2024-01-01T00:01:00Z', status: 'done' },
        ],
        state: { stepCount: 10, state: AgentState.RUNNING },
      };
      await manager.create(runId, state, 10);

      const recovered = await manager.recover(runId);
      expect(recovered.context).toEqual({ counter: 42, name: 'test-agent' });
      expect(recovered.todos).toHaveLength(2);
      expect(recovered.todos[0]!.id).toBe('t1');
    });

    it('throws CheckpointError when no checkpoint exists', async () => {
      const runId = uuidv7() as ReturnType<typeof uuidv7>;
      await expect(manager.recover(runId)).rejects.toThrow(CheckpointError);
    });

    it('replays events after the checkpoint', async () => {
      const runId = uuidv7() as ReturnType<typeof uuidv7>;
      await manager.create(runId, makeState({ step: 1 }), 5);

      // Log events after the checkpoint
      await store.logEvent({
        eventId: uuidv7(),
        runId,
        type: 'agent.step',
        timestamp: Date.now() + 10,
        state: AgentState.RUNNING,
        payload: { stepNumber: 6, action: 'step-6' },
      });
      await store.logEvent({
        eventId: uuidv7(),
        runId,
        type: 'agent.step',
        timestamp: Date.now() + 20,
        state: AgentState.RUNNING,
        payload: { stepNumber: 7, action: 'step-7' },
      });

      const events: AgentEvent[] = [];
      const sm = new AgentStateMachine({
        runId,
        initialState: AgentState.CHECKPOINTED,
        onEvent: (e) => events.push(e),
      });
      const recovered = await manager.recover(runId, sm);
      expect(events).toHaveLength(1); // recovery_resumed event
      expect(events[0]!.type).toBe('recovery.resumed');
      expect(events[0]!.payload.eventReplayed).toBe(2);
    });

    it('uses todos from the store if available', async () => {
      const runId = uuidv7() as ReturnType<typeof uuidv7>;
      await manager.create(runId, makeState({ x: 1 }), 0);
      // Add a todo after checkpoint
      const { Todo: _Todo } = await import('../types.js');
      void _Todo;
      await store.upsertTodo(
        { id: 'new-todo', description: 'post-cp', enqueuedAt: '2024-01-01T00:00:00Z', status: 'pending' },
        runId,
      );
      const recovered = await manager.recover(runId);
      expect(recovered.todos).toHaveLength(1);
      expect(recovered.todos[0]!.id).toBe('new-todo');
    });
  });

  describe('listCheckpoints()', () => {
    it('returns all checkpoint ids for a run', async () => {
      const runId = uuidv7() as ReturnType<typeof uuidv7>;
      await manager.create(runId, makeState(), 0);
      await manager.create(runId, makeState(), 5);
      const ids = await manager.listCheckpoints(runId);
      expect(ids).toHaveLength(2);
    });
  });

  describe('auto-checkpoint', () => {
    it('onStep returns shouldCheckpoint=false before threshold', () => {
      const runId = uuidv7() as ReturnType<typeof uuidv7>;
      const result = manager.onStep(runId, 'step');
      expect(result.shouldCheckpoint).toBe(false);
    });

    it('onStep returns shouldCheckpoint=true at threshold', () => {
      const runId = uuidv7() as ReturnType<typeof uuidv7>;
      const m = makeManager(store, 3);
      m.onStep(runId, 's1');
      m.onStep(runId, 's2');
      const result = m.onStep(runId, 's3');
      expect(result.shouldCheckpoint).toBe(true);
    });

    it('autoCheckpoint creates a checkpoint from the snapshot', async () => {
      const runId = uuidv7() as ReturnType<typeof uuidv7>;
      manager.updateSnapshot(runId, makeState({ auto: true }));
      const id = await manager.autoCheckpoint(runId);
      expect(id).toBeDefined();
      expect(await manager.hasCheckpoint(runId)).toBe(true);
    });

    it('autoCheckpoint uses fallbackState if no snapshot registered', async () => {
      const runId = uuidv7() as ReturnType<typeof uuidv7>;
      const id = await manager.autoCheckpoint(runId, makeState({ fallback: true }));
      expect(id).toBeDefined();
      expect(await manager.hasCheckpoint(runId)).toBe(true);
    });

    it('autoCheckpoint returns undefined if no snapshot and no fallback', async () => {
      const runId = uuidv7() as ReturnType<typeof uuidv7>;
      const result = await manager.autoCheckpoint(runId);
      expect(result).toBeUndefined();
    });
  });

  describe('deleteCheckpoint', () => {
    it('deletes a checkpoint by id', async () => {
      const runId = uuidv7() as ReturnType<typeof uuidv7>;
      const id = await manager.create(runId, makeState());
      const deleted = await manager.deleteCheckpoint(id);
      expect(deleted).toBe(1);
      expect(await manager.hasCheckpoint(runId)).toBe(false);
    });
  });
});
