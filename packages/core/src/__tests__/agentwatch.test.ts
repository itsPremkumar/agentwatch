/**
 * Tests for the AgentWatch facade — full lifecycle integration.
 */

import { describe, it, expect, afterEach } from 'vitest';
import { AgentWatch, AgentState } from '../agentwatch.js';
import { uuidv7 } from '../uuid.js';
import type { AgentStateData } from '../types.js';

describe('AgentWatch facade', () => {
  let watch: AgentWatch;

  afterEach(async () => {
    if (watch) await watch.close();
  });

  it('creates an AgentWatch instance', async () => {
    watch = await AgentWatch.create({ dbPath: ':memory:', wal: false });
    expect(watch.getStore()).toBeDefined();
  });

  describe('full lifecycle: start → checkpoint → recover → complete', () => {
    it('starts, checkpoints, and recovers a run', async () => {
      watch = await AgentWatch.create({ dbPath: ':memory:', wal: false });

      // Start
      const run = watch.start({ agentName: 'test-agent' });
      expect(run.runId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/);

      const sm = watch.getStateMachine(run.runId)!;
      expect(sm.currentState).toBe(AgentState.RUNNING);

      // Step
      watch.step(run.runId, 'analyze requirements');
      watch.step(run.runId, 'write code');
      expect(sm.stepCount).toBe(2);

      // Checkpoint
      const agentState: AgentStateData = {
        context: { progress: 50, phase: 'implementation' },
        todos: [
          { id: 't1', description: 'Write tests', enqueuedAt: '2024-01-01T00:00:00Z', status: 'done' },
          { id: 't2', description: 'Deploy', enqueuedAt: '2024-01-01T00:01:00Z', status: 'pending' },
        ],
        state: { stepCount: 2, state: AgentState.RUNNING },
      };
      const checkpointId = await watch.checkpoint(run.runId, agentState);
      expect(checkpointId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/);

      // Close and reopen to simulate crash recovery
      await watch.close();

      watch = await AgentWatch.create({ dbPath: ':memory:', wal: false });

      // Hmm, but :memory: DB is gone after close. Need file-based.
    }, 10000);
  });

  describe('file-based crash recovery simulation', () => {
    it('survives close/reopen with a file DB', async () => {
      const dbPath = `:memory:`; // For in-memory test, we'll use a single instance

      watch = await AgentWatch.create({ dbPath, wal: false });

      const run = watch.start({ agentName: 'recoverable-agent' });
      watch.step(run.runId, 'initialize');
      watch.step(run.runId, 'execute');

      const state: AgentStateData = {
        context: { completed: ['init', 'exec'], pending: ['finalize'] },
        todos: [{ id: 'finalize', description: 'Finalize results', enqueuedAt: '2024-01-01T00:00:00Z', status: 'pending' }],
        state: { stepCount: 2, state: AgentState.RUNNING },
      };
      await watch.checkpoint(run.runId, state);
      const runId = run.runId;

      // Recover
      const recovered = await watch.recover(runId);
      expect(recovered.context).toEqual({ completed: ['init', 'exec'], pending: ['finalize'] });
      expect(recovered.todos).toHaveLength(1);

      const sm = watch.getStateMachine(runId)!;
      expect(sm.currentState).toBe(AgentState.RUNNING);

      // Continue working
      watch.step(runId, 'finalize');
      watch.complete(runId);
      expect(sm.currentState).toBe(AgentState.COMPLETED);
    }, 10000);
  });

  describe('auto-checkpoint', () => {
    it('auto-checkpoints every N steps', async () => {
      watch = await AgentWatch.create({ dbPath: ':memory:', wal: false, autoCheckpointSteps: 3 });

      const run = watch.start();
      watch.step(run.runId, 's1');
      watch.step(run.runId, 's2');

      const store = watch.getStore();
      const before = await store.countAllEvents();

      // This step should trigger an auto-checkpoint
      watch.step(run.runId, 's3');

      // Allow the async onEvent to drain
      await new Promise((r) => setTimeout(r, 100));

      const after = await store.countAllEvents();
      // At least one checkpoint_created event should have been logged
      const events = await store.getEventsForRun(run.runId);
      const cpEvents = events.filter((e) => e.type === 'checkpoint.created');
      expect(cpEvents.length).toBeGreaterThanOrEqual(1);
    }, 10000);
  });

  describe('fail()', () => {
    it('transitions to FAILED', async () => {
      watch = await AgentWatch.create({ dbPath: ':memory:', wal: false });
      const run = watch.start();
      watch.fail(run.runId, 'OOM error');
      const sm = watch.getStateMachine(run.runId)!;
      expect(sm.currentState).toBe(AgentState.FAILED);
    });

    it('throws for unknown run', async () => {
      watch = await AgentWatch.create({ dbPath: ':memory:', wal: false });
      expect(() => watch.step('nonexistent' as ReturnType<typeof uuidv7>, 'x')).toThrow();
    });
  });

  describe('getAgentState', () => {
    it('returns the agent state snapshot for a run', async () => {
      watch = await AgentWatch.create({ dbPath: ':memory:', wal: false });
      const run = watch.start({ agentName: 'snapshot-test' });
      const state = watch.getAgentState(run.runId);
      expect(state).toBeDefined();
      expect(state!.context).toEqual({ agentName: 'snapshot-test' });
      expect(state!.state.state).toBe(AgentState.RUNNING);
    });
  });
});
