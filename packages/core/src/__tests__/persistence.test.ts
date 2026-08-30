/**
 * Tests for SQLiteStore persistence layer.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { SQLiteStore } from '../persistence.js';
import { uuidv7 } from '../uuid.js';
import { AgentState } from '../types.js';
import type { AgentEvent, Todo } from '../types.js';

const makeStore = () => new SQLiteStore({ dbPath: ':memory:', wal: false });

describe('SQLiteStore', () => {
  let store: SQLiteStore;

  beforeAll(() => {
    store = makeStore();
    store.init();
  });

  afterAll(() => {
    store.close();
  });

  describe('init / close', () => {
    it('creates tables after init', async () => {
      const s = makeStore();
      await s.init();
      // Insert something to verify tables exist
      await s.logEvent({
        eventId: uuidv7(),
        runId: uuidv7() as ReturnType<typeof uuidv7>,
        timestamp: Date.now(),
        type: 'agent.step',
        state: AgentState.RUNNING,
        payload: { stepNumber: 0, action: 'test' },
      });
      const count = await s.countAllEvents();
      expect(count).toBeGreaterThanOrEqual(1);
      await s.close();
    });

    it('init is idempotent', async () => {
      const s = makeStore();
      await s.init();
      await s.init(); // should not throw
      await s.close();
    });
  });

  describe('logEvent / getEventsForRun', () => {
    it('logs events and retrieves them in sequence order', async () => {
      const runId = uuidv7() as ReturnType<typeof uuidv7>;
      const events: AgentEvent[] = [];

      for (let i = 0; i < 3; i++) {
        const event: AgentEvent = {
          eventId: uuidv7(),
          runId,
          timestamp: Date.now(),
          type: 'agent.step',
          state: AgentState.RUNNING,
          payload: { stepNumber: i, action: `step-${i}` },
        };
        await store.logEvent(event);
        events.push(event);
      }

      const rows = await store.getEventsForRun(runId);
      expect(rows).toHaveLength(3);
      // Verify sequencing
      expect(rows[0]!.seq).toBe(0);
      expect(rows[1]!.seq).toBe(1);
      expect(rows[2]!.seq).toBe(2);
      // Verify ordering
      expect(rows[0]!.type).toBe('agent.step');
    });

    it('assigns sequential sequence numbers', async () => {
      const runId = uuidv7() as ReturnType<typeof uuidv7>;
      const seqs: number[] = [];
      for (let i = 0; i < 5; i++) {
        const seq = await store.logEvent({
          eventId: uuidv7(),
          runId,
          type: 'agent.step',
          timestamp: Date.now() + i,
          state: AgentState.RUNNING,
          payload: { stepNumber: i, action: 'x' },
        });
        seqs.push(seq);
      }
      expect(seqs).toEqual([0, 1, 2, 3, 4]);
    });

    it('getEventsForRunPaginated returns a slice', async () => {
      const runId = uuidv7() as ReturnType<typeof uuidv7>;
      for (let i = 0; i < 5; i++) {
        await store.logEvent({
          eventId: uuidv7(),
          runId,
          type: 'agent.step',
          timestamp: Date.now(),
          state: AgentState.RUNNING,
          payload: { stepNumber: i, action: `step-${i}` },
        });
      }
      const page1 = await store.getEventsForRunPaginated(runId, 0, 2);
      expect(page1).toHaveLength(2);
      const page2 = await store.getEventsForRunPaginated(runId, 2, 2);
      expect(page2).toHaveLength(2);
    });

    it('countEventsForRun returns correct count', async () => {
      const runId = uuidv7() as ReturnType<typeof uuidv7>;
      for (let i = 0; i < 3; i++) {
        await store.logEvent({
          eventId: uuidv7(),
          runId,
          type: 'agent.step',
          timestamp: Date.now(),
          state: AgentState.RUNNING,
          payload: { stepNumber: i, action: 'x' },
        });
      }
      const count = await store.countEventsForRun(runId);
      expect(count).toBe(3);
    });

    it('countAllEvents returns total events', async () => {
      const before = await store.countAllEvents();
      await store.logEvent({
        eventId: uuidv7(),
        runId: uuidv7() as ReturnType<typeof uuidv7>,
        type: 'agent.step',
        timestamp: Date.now(),
        state: AgentState.RUNNING,
        payload: { stepNumber: 0, action: 'x' },
      });
      const after = await store.countAllEvents();
      expect(after).toBe(before + 1);
    });
  });

  describe('todos', () => {
    it('upserts and retrieves todos', async () => {
      const runId = uuidv7() as ReturnType<typeof uuidv7>;
      const todo: Todo = {
        id: 'todo-1',
        description: 'Do something',
        enqueuedAt: '2024-01-01T00:00:00Z',
        startedAt: '2024-01-01T00:01:00Z',
        completedAt: '2024-01-01T00:02:00Z',
        status: 'done',
        metadata: { priority: 'high' },
      };
      await store.upsertTodo(todo, runId);
      const todos = await store.getTodosForRun(runId);
      expect(todos).toHaveLength(1);
      expect(todos[0]!.id).toBe('todo-1');
      expect(todos[0]!.status).toBe('done');
      expect(todos[0]!.metadata).toEqual({ priority: 'high' });
      expect(todos[0]!.startedAt).toBe('2024-01-01T00:01:00Z');
    });

    it('clears todos for a run', async () => {
      const runId = uuidv7() as ReturnType<typeof uuidv7>;
      await store.upsertTodo({ id: 't1', description: 'a', enqueuedAt: '2024-01-01T00:00:00Z', status: 'pending' }, runId);
      await store.upsertTodo({ id: 't2', description: 'b', enqueuedAt: '2024-01-01T00:01:00Z', status: 'pending' }, runId);
      const deleted = await store.clearTodosForRun(runId);
      expect(deleted).toBe(2);
      const todos = await store.getTodosForRun(runId);
      expect(todos).toHaveLength(0);
    });
  });

  describe('checkpoints', () => {
    it('inserts and retrieves a checkpoint', async () => {
      const runId = uuidv7() as ReturnType<typeof uuidv7>;
      const checkpointId = uuidv7();
      await store.insertCheckpoint({
        id: checkpointId,
        runId,
        ts: Date.now(),
        agentState: AgentState.CHECKPOINTED,
        snapshot: JSON.stringify({ context: { x: 1 }, todos: [], state: {} }),
        stepNumber: 5,
      });
      const latest = await store.getLatestCheckpoint(runId);
      expect(latest).toBeDefined();
      expect(latest!.id).toBe(checkpointId);
      const parsed = JSON.parse(latest!.snapshot);
      expect(parsed.context).toEqual({ x: 1 });
      expect(latest!.stepNumber).toBe(5);
    });

    it('gets latest checkpoint by timestamp desc', async () => {
      const runId = uuidv7() as ReturnType<typeof uuidv7>;
      await store.insertCheckpoint({
        id: uuidv7(), runId, ts: 1000, agentState: AgentState.CHECKPOINTED, snapshot: '{}', stepNumber: 1,
      });
      await store.insertCheckpoint({
        id: uuidv7(), runId, ts: 2000, agentState: AgentState.CHECKPOINTED, snapshot: '{}', stepNumber: 2,
      });
      const latest = await store.getLatestCheckpoint(runId);
      expect(latest!.ts).toBe(2000);
      expect(latest!.stepNumber).toBe(2);
    });

    it('returns undefined when no checkpoint exists', async () => {
      const runId = uuidv7() as ReturnType<typeof uuidv7>;
      const result = await store.getLatestCheckpoint(runId);
      expect(result).toBeUndefined();
    });

    it('lists all checkpoints for a run', async () => {
      const runId = uuidv7() as ReturnType<typeof uuidv7>;
      await store.insertCheckpoint({ id: uuidv7(), runId, ts: 1000, agentState: AgentState.CHECKPOINTED, snapshot: '{}', stepNumber: 1 });
      await store.insertCheckpoint({ id: uuidv7(), runId, ts: 2000, agentState: AgentState.CHECKPOINTED, snapshot: '{}', stepNumber: 2 });
      const all = await store.getCheckpointsForRun(runId);
      expect(all).toHaveLength(2);
      // Oldest first
      expect(all[0]!.ts).toBe(1000);
      expect(all[1]!.ts).toBe(2000);
    });

    it('deletes a checkpoint by id', async () => {
      const runId = uuidv7() as ReturnType<typeof uuidv7>;
      const cpId = uuidv7();
      await store.insertCheckpoint({ id: cpId, runId, ts: Date.now(), agentState: AgentState.CHECKPOINTED, snapshot: '{}', stepNumber: 1 });
      const deleted = await store.deleteCheckpoint(cpId);
      expect(deleted).toBe(1);
      const latest = await store.getLatestCheckpoint(runId);
      expect(latest).toBeUndefined();
    });
  });
});
