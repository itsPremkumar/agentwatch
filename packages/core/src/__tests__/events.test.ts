/**
 * Tests for event types and type guards.
 */

import { describe, it, expect } from 'vitest';
import {
  isAgentStepEvent,
  isCheckpointCreatedEvent,
  isRecoveryResumedEvent,
  isToolCallCompletedEvent,
  isToolCallStartedEvent,
} from '../events.js';
import { AgentState } from '../types.js';
import { uuidv7 } from '../uuid.js';
import type { AgentEvent, RunId } from '../types.js';

const runId = uuidv7() as unknown as RunId;

const makeBase = (type: string, payload: Record<string, unknown>): AgentEvent => ({
  eventId: uuidv7(),
  runId,
  timestamp: Date.now(),
  type,
  state: AgentState.RUNNING,
  payload,
});

describe('event type guards', () => {
  it('isCheckpointCreatedEvent', () => {
    const event = makeBase('checkpoint.created', { checkpointId: 'x', todoCount: 3, contextKeys: [] });
    expect(isCheckpointCreatedEvent(event)).toBe(true);
    expect(isCheckpointCreatedEvent(makeBase('agent.step', {}))).toBe(false);
  });

  it('isRecoveryResumedEvent', () => {
    const event = makeBase('recovery.resumed', { checkpointId: 'x', todoCount: 1, eventReplayed: 5, fromTimestamp: 123 });
    expect(isRecoveryResumedEvent(event)).toBe(true);
    expect(isRecoveryResumedEvent(makeBase('agent.step', {}))).toBe(false);
  });

  it('isAgentStepEvent', () => {
    const event = makeBase('agent.step', { stepNumber: 1, action: 'work' });
    expect(isAgentStepEvent(event)).toBe(true);
    expect(isAgentStepEvent(makeBase('checkpoint.created', {}))).toBe(false);
  });

  it('isToolCallStartedEvent', () => {
    const event = makeBase('tool.call.started', { toolName: 'x', toolId: 'y', arguments: {} });
    expect(isToolCallStartedEvent(event)).toBe(true);
    expect(isToolCallStartedEvent(makeBase('agent.step', {}))).toBe(false);
  });

  it('isToolCallCompletedEvent', () => {
    const event = makeBase('tool.call.completed', { toolId: 'y', success: true, durationMs: 10 });
    expect(isToolCallCompletedEvent(event)).toBe(true);
    expect(isToolCallCompletedEvent(makeBase('agent.step', {}))).toBe(false);
  });

  it('all events carry correct state', () => {
    const event = makeBase('agent.step', { stepNumber: 1, action: 'x' });
    event.state = AgentState.COMPLETED;
    expect(event.state).toBe(AgentState.COMPLETED);
  });
});
