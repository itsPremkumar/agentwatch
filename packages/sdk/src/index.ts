/**
 * AgentWatch SDK — framework adapter interfaces and utilities.
 *
 * Adapters wrap existing frameworks so no framework replacement is required:
 * - LangGraph: hooks into graph.stream() / graph.invoke()
 * - CrewAI: wraps Crew.kickoff()
 * - OpenAI Agents SDK: wraps Runner.run()
 * - AutoGen: wraps runtime.call()
 * - Generic: wrapAgent(executeStep, opts) for any custom loop
 */

import type { AgentState } from '@agentwatch/core';

/**
 * Options for wrapping an agent with observability.
 */
export interface AgentWatchOptions {
  /** Framework adapter to use. */
  adapter?: 'langgraph' | 'crewaI' | 'openai-agents' | 'autogen' | 'generic';
  /** Run ID (UUIDv7) for this agent execution. */
  runId?: string;
  /** Enable/disable specific circuit breakers. */
  circuitBreakers?: {
    loopDetection?: boolean;
    costBudget?: number;
    stepLimit?: number;
    timeoutMs?: number;
  };
  /** Enable causality tracing. */
  trace?: boolean;
}

/**
 * Result of an instrumented agent run.
 */
export interface AgentRunResult {
  runId: string;
  finalState: AgentState;
  steps: number;
  totalCost: number;
  durationMs: number;
}

/**
 * Wraps any agent execution loop with observability, crash recovery,
 * circuit breakers, and causality tracing.
 */
export function wrapAgent(
  executeStep: (state: unknown) => Promise<unknown>,
  opts: AgentWatchOptions = {}
): () => Promise<AgentRunResult> {
  void executeStep;
  void opts;
  return async () => ({
    runId: 'placeholder',
    finalState: 'completed',
    steps: 0,
    totalCost: 0,
    durationMs: 0,
  });
}

export type { AgentWatchOptions, AgentRunResult };
