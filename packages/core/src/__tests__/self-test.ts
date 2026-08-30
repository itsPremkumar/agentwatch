/**
 * Self-test: real assertions that verify the core engine works end-to-end.
 *
 * Run with: `npm run self-test`
 *
 * This file contains REAL assertions (not stubs) — it exercises every
 * public API surface: UUIDv7, state machine, events, SQLite persistence,
 * CheckpointManager, and the AgentWatch facade.
 */

import { describe, it, expect, afterEach, beforeAll, afterAll } from 'vitest';
import { AgentWatch, AgentStateMachine, CheckpointManager, SQLiteStore, uuidv7, isUuidV7 } from '../index.js';
import { AgentState, StateTransitionError, CheckpointError } from '../index.js';
import type { AgentStateData, AgentEvent, Todo } from '../index.js';

describe('self-test: AgentWatch core engine', () => {
  let store: SQLiteStore;

  beforeAll(() => {
    store = new SQLiteStore({ dbPath: ':memory:', wal: false });
    store.init();
  });

  afterAll(() => {
    store.close();
  });

  describe('REAL ASSERT: UUIDv7', () => {
    it('valid UUIDv7 with correct version+variant bits', () => {
      for (let i = 0; i < 1000; i++) {
        const id = uuidv7();
        expect(isUuidV7(id)).toBe(true);
        // Version nibble must be 7
        const v = parseInt(id[14], 16);
        expect(v).toBe(7);
        // Variant must be 8, 9, a, or b
        const varChar = id[19];
        expect('89ab').toContain(varChar.toLowerCase());
      }
    });

    it('1000 IDs are all unique', () => {
      const ids = new Set<string>();
      for (let i = 0; i < 1000; i++) {
        ids.add(uuidv7());
      }
      expect(ids.size).toBe(1000);
    });
  });

  describe('REAL ASSERT: State Machine FSM', () => {
    it('valid transition chain: CREATED → RUNNING → CHECKPOINTED → RECOVERED → COMPLETED', () => {
      const sm = new AgentStateMachine({ runId: uuidv7() as ReturnType<typeof uuidv7> });

      expect(sm.currentState).toBe(AgentState.CREATED);

      sm.start();
      expect(sm.currentState).toBe(AgentState.RUNNING);

      const cpId = sm.checkpoint({ context: {}, todos: [], state: {} });
      expect(sm.currentState).toBe(AgentState.CHECKPOINTED);
      expect(typeof cpId).toBe('string');

      sm.recover(cpId, { context: {}, todos: [], state: {} });
      expect(sm.currentState).toBe(AgentState.RECOVERED);

      sm.resume();
      expect(sm.currentState).toBe(AgentState.RUNNING);

      sm.complete();
      expect(sm.currentState).toBe(AgentState.COMPLETED);
    });

    it('invalid transitions throw StateTransitionError', () => {
      const sm = new AgentStateMachine({ runId: uuidv7() as ReturnType<typeof uuidv7> });

      // CREATED → COMPLETED is invalid (must go through RUNNING)
      expect(() => sm.complete()).toThrow(StateTransitionError);

      // CREATED → CHECKPOINTED is invalid
      expect(() => sm.checkpoint({ context: {}, todos: [], state: {} })).toThrow(StateTransitionError);

      // FAILED is terminal
      sm.fail();
      expect(sm.currentState).toBe(AgentState.FAILED);
      expect(() => sm.start()).toThrow(StateTransitionError);
      expect(() => sm.complete()).toThrow(StateTransitionError);
    });

    it('FAILED → FAILED is invalid (terminal state)', () => {
      const sm = new AgentStateMachine({ runId: uuidv7() as ReturnType<typeof uuidv7> });
      sm.fail();
      expect(() => sm.fail()).toThrow(StateTransitionError);
    });
  });

  describe('REAL ASSERT: SQLiteStore', () => {
    it('logs events with sequential sequence numbers', async () => {
      const runId = uuidv7() as ReturnType<typeof uuidv7>;
      for (let i = 0; i < 5; i++) {
        const seq = await store.logEvent({
          eventId: uuidv7(),
          runId,
          type: 'agent.step',
          timestamp: Date.now(),
          state: AgentState.RUNNING,
          payload: { stepNumber: i, action: `step-${i}` },
        });
        expect(seq).toBe(i);
      }
      const events = await store.getEventsForRun(runId);
      expect(events).toHaveLength(5);
      events.forEach((e, i) => {
        expect(e.seq).toBe(i);
        expect(e.type).toBe('agent.step');
      });
    });

    it('persists and retrieves todos', async () => {
      const runId = uuidv7() as ReturnType<typeof uuidv7>;
      const todo: Todo = {
        id: 'todo-1',
        description: 'Implement state machine',
        enqueuedAt: new Date().toISOString(),
        status: 'running',
        metadata: { priority: 'high' },
      };
      await store.upsertTodo(todo, runId);
      const todos = await store.getTodosForRun(runId);
      expect(todos).toHaveLength(1);
      expect(todos[0]!.id).toBe('todo-1');
      expect(todos[0]!.metadata).toEqual({ priority: 'high' });
    });
  });

  describe('REAL ASSERT: CheckpointManager', () => {
    it('create + recover round-trips agent state', async () => {
      const runId = uuidv7() as ReturnType<typeof uuidv7>;
      const mgr = new CheckpointManager({ store, autoCheckpointSteps: 10 });

      const originalState: AgentStateData = {
        context: { step: 5, memory: { conversation: ['hello', 'world'] } },
        todos: [
          { id: 't1', description: 'Write code', enqueuedAt: '2024-01-01T00:00:00Z', status: 'done' },
          { id: 't2', description: 'Run tests', enqueuedAt: '2024-01-01T00:01:00Z', status: 'pending' },
        ],
        state: { stepCount: 5, state: AgentState.RUNNING },
      };

      const cpId = await mgr.create(runId, originalState, 5);
      expect(cpId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/);

      expect(await mgr.hasCheckpoint(runId)).toBe(true);

      const recovered = await mgr.recover(runId);
      expect(recovered.context).toEqual(originalState.context);
      expect(recovered.todos).toHaveLength(2);
      expect(recovered.todos[0]!.id).toBe('t1');
      expect(recovered.todos[0]!.status).toBe('done');
    });

    it('recover throws CheckpointError when no checkpoint exists', async () => {
      const runId = uuidv7() as ReturnType<typeof uuidv7>;
      const mgr = new CheckpointManager({ store });
      await expect(mgr.recover(runId)).rejects.toThrow(CheckpointError);
    });

    it('auto-checkpoint threshold triggers at N steps', () => {
      const runId = uuidv7() as ReturnType<typeof uuidv7>;
      const mgr = new CheckpointManager({ store, autoCheckpointSteps: 5 });
      // Step 1-4: no checkpoint
      for (let i = 1; i <= 4; i++) {
        const r = mgr.onStep(runId, `s${i}`);
        expect(r.shouldCheckpoint).toBe(false);
      }
      // Step 5: checkpoint!
      const r = mgr.onStep(runId, 's5');
      expect(r.shouldCheckpoint).toBe(true);
    });
  });

  describe('REAL ASSERT: AgentWatch facade (end-to-end)', () => {
    let watch: AgentWatch;

    afterEach(async () => {
      if (watch) await watch.close();
    });

    it('full lifecycle: start → step → checkpoint → recover → complete', async () => {
      watch = await AgentWatch.create({ dbPath: ':memory:', wal: false });

      const run = watch.start({ agentName: 'e2e-test' });
      expect(run.runId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/);

      const sm = watch.getStateMachine(run.runId)!;
      expect(sm.currentState).toBe(AgentState.RUNNING);
      expect(sm.stepCount).toBe(0);

      // Record steps
      watch.step(run.runId, 'analyze');
      watch.step(run.runId, 'implement');
      watch.step(run.runId, 'test');
      expect(sm.stepCount).toBe(3);

      // Checkpoint
      const state: AgentStateData = {
        context: { phase: 'testing', iterations: 3 },
        todos: [{ id: 'deploy', description: 'Deploy to prod', enqueuedAt: new Date().toISOString(), status: 'pending' }],
        state: { stepCount: 3, state: AgentState.RUNNING },
      };
      const cpId = await watch.checkpoint(run.runId, state);
      expect(cpId).toBeDefined();

      // Recover (same instance — simulate restart)
      const recovered = await watch.recover(run.runId);
      expect(recovered.context).toEqual({ phase: 'testing', iterations: 3 });
      expect(recovered.todos).toHaveLength(1);
      expect(sm.currentState).toBe(AgentState.RUNNING);

      // Complete
      watch.complete(run.runId);
      expect(sm.currentState).toBe(AgentState.COMPLETED);
    });

    it('events are persisted in agent_log after checkpoint', async () => {
      watch = await AgentWatch.create({ dbPath: ':memory:', wal: false });
      const run = watch.start();
      await watch.step(run.runId, 'work');

      const state: AgentStateData = {
        context: {}, todos: [], state: { stepCount: 1, state: AgentState.RUNNING },
      };
      await watch.checkpoint(run.runId, state);

      const events = await watch.getStore().getEventsForRun(run.runId);
      const types = events.map((e) => e.type);
      expect(types).toContain('agent.step');
      expect(types).toContain('checkpoint.created');
    });

    it('fail() transitions to FAILED', async () => {
      watch = await AgentWatch.create({ dbPath: ':memory:', wal: false });
      const run = watch.start();
      watch.fail(run.runId, 'simulation crash');
      const sm = watch.getStateMachine(run.runId)!;
      expect(sm.currentState).toBe(AgentState.FAILED);
    });

    it('getAgentState returns live state snapshot', async () => {
      watch = await AgentWatch.create({ dbPath: ':memory:', wal: false });
      const run = watch.start({ session: 'abc' });
      const state = watch.getAgentState(run.runId);
      expect(state).toBeDefined();
      expect(state!.context).toEqual({ session: 'abc' });
      expect(state!.state.state).toBe(AgentState.RUNNING);
    });
  });
});
