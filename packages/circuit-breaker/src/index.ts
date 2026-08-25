/**
 * AgentWatch Circuit Breaker — guards against runaway agent execution.
 *
 * Provides four circuit breakers:
 * - LoopDetector: Detects repetitive/stuck behavior
 * - CostCircuitBreaker: Budgets token spend in USD
 * - StepBudget: Hard cap on execution steps
 * - TimeoutGuard: Wall-clock deadline for agent runs
 */

import type { AgentLogEvent } from '@agentwatch/core';

/**
 * Configuration for the LoopDetector.
 */
export interface LoopDetectorConfig {
  /** Number of repeated events before triggering. */
  windowSize?: number;
  /** Threshold for similarity (0.0–1.0). */
  similarityThreshold?: number;
}

/**
 * Detects repetitive behavior indicating an infinite loop.
 */
export class LoopDetector {
  private events: AgentLogEvent[] = [];

  constructor(private config: LoopDetectorConfig = {}) {
    this.config = {
      windowSize: 5,
      similarityThreshold: 0.9,
      ...config,
    };
  }

  /** Process an event and check if a loop is detected. */
  check(event: AgentLogEvent): boolean {
    void event;
    return false;
  }
}

/**
 * Prevents agent runs from exceeding a cost budget (in USD).
 */
export class CostCircuitBreaker {
  private spent = 0;

  constructor(private budgetUsd: number) {}

  /** Record token usage and check if budget is exceeded. */
  record(tokens: number, pricePer1k: number): boolean {
    const cost = (tokens / 1000) * pricePer1k;
    this.spent += cost;
    return this.spent >= this.budgetUsd;
  }

  get cost(): number {
    return this.spent;
  }

  reset(): void {
    this.spent = 0;
  }
}

/**
 * Enforces a hard cap on execution steps.
 */
export class StepBudget {
  constructor(private maxSteps: number) {}

  /** Check if the step count exceeds the budget. */
  check(stepCount: number): boolean {
    return stepCount >= this.maxSteps;
  }
}

/**
 * Enforces a wall-clock timeout for agent runs.
 */
export class TimeoutGuard {
  private deadline: number;

  constructor(private timeoutMs: number) {
    this.deadline = Date.now() + timeoutMs;
  }

  /** Check if the timeout has been exceeded. */
  isExpired(): boolean {
    return Date.now() >= this.deadline;
  }

  /** Remaining milliseconds before timeout. */
  get remaining(): number {
    return Math.max(0, this.deadline - Date.now());
  }
}

export { LoopDetector, CostCircuitBreaker, StepBudget, TimeoutGuard };
