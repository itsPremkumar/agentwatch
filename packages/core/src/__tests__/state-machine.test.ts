/**
 * Tests for the agent state machine.
 */

import { describe, it, expect } from 'vitest';
import { AgentStateMachine, AgentState } from '../state-machine.js';
import { StateTransitionError } from '../types.js';
import { uuidv7 } from '../uuid.js';
import type { AgentEvent, RunId } from '../types.js';

const newRunId = (): RunId => uuidv7() as unknown as RunId;

const makeMachine = (onEvent?: (event: AgentEvent) => void) => {
  return new AgentStateMachine({
    runId: newRunId(),
    onEvent: onEvent ?? undefined,
    autoCheckpointSteps: 10,
  });
};

describe('AgentStateMachine', () => {
  describe('initial state', () => {
    it('starts in CREATED state', () => {
      const sm = makeMachine();
      expect(sm.currentState).toBe(AgentState.CREATED);
      expect(sm.stepCount).toBe(0);
    });

    it('can start with a custom initial state', () => {
      const sm = new AgentStateMachine({
        runId: newRunId(),
        initialState: AgentState.CHECKPOINTED,
      });
      expect(sm.currentState).toBe(AgentState.CHECKPOINTED);
    });
  });

  describe('start() — CREATED → RUNNING', () => {
    it('transitions CREATED → RUNNING', () => {
      const sm = makeMachine();
      sm.start();
      expect(sm.currentState).toBe(AgentState.RUNNING);
    });

    it('emits an init agent_step event when initialState provided', () => {
      const events: AgentEvent[] = [];
      const sm = makeMachine((e) => events.push(e));
      sm.start({ context: { foo: 'bar' }, todos: [], state: { hello: 'world' } });
      const initEvent = events.find((e) => e.type === 'agent.step');
      expect(initEvent).toBeDefined();
      expect((initEvent as AgentEvent).payload.action).toBe('init');
      expect((initEvent as AgentEvent).payload.contextAfter).toEqual({ foo: 'bar' });
    });
  });

  describe('checkpoint() — RUNNING → CHECKPOINTED', () => {
    it('transitions RUNNING → CHECKPOINTED', () => {
      const sm = makeMachine();
      sm.start();
      const id = sm.checkpoint({ context: {}, todos: [], state: {} });
      expect(sm.currentState).toBe(AgentState.CHECKPOINTED);
      expect(typeof id).toBe('string');
      expect(id.length).toBe(36);
    });

    it('emits a checkpoint_created event', () => {
      const events: AgentEvent[] = [];
      const sm = makeMachine((e) => events.push(e));
      sm.start();
      sm.checkpoint({
        context: { key: 'val' },
        todos: [{ id: 't1', description: 'do thing', enqueuedAt: '2024-01-01T00:00:00Z', status: 'pending' }],
        state: {},
      });
      const cpEvent = events.find((e) => e.type === 'checkpoint.created');
      expect(cpEvent).toBeDefined();
      expect((cpEvent as AgentEvent).payload.todoCount).toBe(1);
      expect((cpEvent as AgentEvent).payload.contextKeys).toEqual(['key']);
    });

    it('cannot checkpoint from CREATED', () => {
      const sm = makeMachine();
      expect(() => sm.checkpoint({ context: {}, todos: [], state: {} })).toThrow(StateTransitionError);
    });
  });

  describe('recover() — CHECKPOINTED → RECOVERED', () => {
    it('transitions CHECKPOINTED → RECOVERED', () => {
      const sm = makeMachine();
      sm.start();
      sm.checkpoint({ context: {}, todos: [], state: {} });
      sm.recover('cp-id', { context: {}, todos: [], state: {} }, 5);
      expect(sm.currentState).toBe(AgentState.RECOVERED);
    });

    it('emits a recovery_resumed event', () => {
      const events: AgentEvent[] = [];
      const sm = makeMachine((e) => events.push(e));
      sm.start();
      sm.checkpoint({ context: {}, todos: [], state: {} });
      sm.recover('cp-id', { context: { restored: true }, todos: [], state: {} }, 3);
      const recEvent = events.find((e) => e.type === 'recovery.resumed');
      expect(recEvent).toBeDefined();
      expect((recEvent as AgentEvent).payload.checkpointId).toBe('cp-id');
      expect((recEvent as AgentEvent).payload.eventReplayed).toBe(3);
      expect((recEvent as AgentEvent).payload.todoCount).toBe(0);
    });

    it('cannot recover from RUNNING', () => {
      const sm = makeMachine();
      sm.start();
      expect(() => sm.recover('cp', { context: {}, todos: [], state: {} })).toThrow(StateTransitionError);
    });
  });

  describe('resume() — RECOVERED → RUNNING', () => {
    it('transitions RECOVERED → RUNNING', () => {
      const sm = makeMachine();
      sm.start();
      sm.checkpoint({ context: {}, todos: [], state: {} });
      sm.recover('cp', { context: {}, todos: [], state: {} });
      sm.resume();
      expect(sm.currentState).toBe(AgentState.RUNNING);
    });
  });

  describe('complete() — RUNNING|RECOVERED → COMPLETED', () => {
    it('completes from RUNNING', () => {
      const sm = makeMachine();
      sm.start();
      sm.complete();
      expect(sm.currentState).toBe(AgentState.COMPLETED);
    });

    it('completes from RECOVERED', () => {
      const sm = makeMachine();
      sm.start();
      sm.checkpoint({ context: {}, todos: [], state: {} });
      sm.recover('cp', { context: {}, todos: [], state: {} });
      sm.complete();
      expect(sm.currentState).toBe(AgentState.COMPLETED);
    });

    it('cannot complete from CREATED', () => {
      const sm = makeMachine();
      expect(() => sm.complete()).toThrow(StateTransitionError);
    });

    it('cannot complete from COMPLETED twice', () => {
      const sm = makeMachine();
      sm.start();
      sm.complete();
      expect(() => sm.complete()).toThrow(StateTransitionError);
    });
  });

  describe('fail() — \* → FAILED', () => {
    it('fails from RUNNING', () => {
      const sm = makeMachine();
      sm.start();
      sm.fail('something went wrong');
      expect(sm.currentState).toBe(AgentState.FAILED);
    });

    it('fails from CREATED', () => {
      const sm = makeMachine();
      sm.fail();
      expect(sm.currentState).toBe(AgentState.FAILED);
    });

    it('fails from COMPLETED', () => {
      const sm = makeMachine();
      sm.start();
      sm.complete();
      sm.fail();
      expect(sm.currentState).toBe(AgentState.FAILED);
    });

    it('cannot fail from FAILED', () => {
      const sm = makeMachine();
      sm.fail();
      expect(() => sm.fail()).toThrow(StateTransitionError);
    });
  });

  describe('step()', () => {
    it('increments step count', () => {
      const sm = makeMachine();
      sm.start();
      sm.step('do work');
      expect(sm.stepCount).toBe(1);
      sm.step('do more');
      expect(sm.stepCount).toBe(2);
    });

    it('emits agent_step events with correct step number and action', () => {
      const events: AgentEvent[] = [];
      const sm = makeMachine((e) => events.push(e));
      sm.start();
      sm.step('first');
      sm.step('second');
      const stepEvents = events.filter((e) => e.type === 'agent.step' && (e.payload.stepNumber as number) > 0);
      expect(stepEvents[0]!.payload.stepNumber).toBe(1);
      expect(stepEvents[0]!.payload.action).toBe('first');
      expect(stepEvents[1]!.payload.stepNumber).toBe(2);
      expect(stepEvents[1]!.payload.action).toBe('second');
    });

    it('willAutoCheckpoint is true at threshold', () => {
      const sm = new AgentStateMachine({
        runId: newRunId(),
        autoCheckpointSteps: 5,
      });
      sm.start();
      for (let i = 0; i < 4; i++) sm.step('work');
      expect(sm.willAutoCheckpoint).toBe(true);
      sm.step('work');
      expect(sm.stepCount).toBe(5);
    });
  });

  describe('toolCallStarted / toolCallCompleted', () => {
    it('emits tool_call_started and tool_call_completed events', () => {
      const events: AgentEvent[] = [];
      const sm = makeMachine((e) => events.push(e));
      sm.start();
      sm.toolCallStarted('calculator', 'tool-1', { expr: '1+1' });
      sm.toolCallCompleted('tool-1', true, { result: '2', durationMs: 5 });
      const started = events.find((e) => e.type === 'tool.call.started');
      const completed = events.find((e) => e.type === 'tool.call.completed');
      expect(started).toBeDefined();
      expect((started as AgentEvent).payload.toolName).toBe('calculator');
      expect((started as AgentEvent).payload.toolId).toBe('tool-1');
      expect(completed).toBeDefined();
      expect((completed as AgentEvent).payload.success).toBe(true);
      expect((completed as AgentEvent).payload.result).toBe('2');
      expect((completed as AgentEvent).payload.durationMs).toBe(5);
    });
  });

  describe('toAgentState', () => {
    it('returns current state snapshot', () => {
      const rid = newRunId();
      const sm = new AgentStateMachine({ runId: rid, autoCheckpointSteps: 10 });
      sm.start();
      sm.step('work');
      const snapshot = sm.toAgentState();
      expect(snapshot.context).toEqual({});
      expect(snapshot.todos).toEqual([]);
      expect(snapshot.state.runId).toBe(rid);
      expect(snapshot.state.state).toBe(AgentState.RUNNING);
      expect(snapshot.state.stepCount).toBe(1);
    });
  });
});
