/**
 * combine — utilities for aggregating multiple guards into a single
 * composite circuit-breaker pipeline.
 */

import type { BreakCondition } from './loop-detector.js';
import { LoopDetector } from './loop-detector.js';
import type { TripResult } from './cost-circuit-breaker.js';
import { CostCircuitBreaker } from './cost-circuit-breaker.js';
import type { BudgetCheckResult } from './step-budget.js';
import { StepBudget } from './step-budget.js';

/** Context passed to all guards during evaluation. */
export interface GuardContext {
  /** The tool or step name being evaluated. */
  toolName: string;
  /** Current step number (1-indexed). */
  step: number;
  /** Cost incurred so far in this step. */
  cost: number;
  /** Timestamp of the event. */
  timestamp: number;
}

/** Decision from a single guard evaluation. */
export interface GuardDecision {
  /** Guard name (e.g. "LoopDetector"). */
  guard: string;
  /** Whether this guard says to break. */
  shouldBreak: boolean;
  /** Why. */
  reason: string;
  /** Detailed result payload. */
  detail: unknown;
}

/** A pluggable guard function. */
export type Guard = (ctx: GuardContext) => GuardDecision;

/**
 * Combine multiple guard functions into a single evaluator.
 * Returns the first guard that says "shouldBreak", or null if all pass.
 */
export function combineGuards(guards: Guard[]): (ctx: GuardContext) => GuardDecision | null {
  return (ctx: GuardContext): GuardDecision | null => {
    for (const guard of guards) {
      const decision = guard(ctx);
      if (decision.shouldBreak) {
        return decision;
      }
    }
    return null;
  };
}

/** Adapter: turns a LoopDetector into a Guard function. */
export function loopGuard(detector: LoopDetector): Guard {
  return (ctx: GuardContext): GuardDecision => {
    const result = detector.recordCall(ctx.toolName, ctx.timestamp);
    if (result) {
      return {
        guard: 'LoopDetector',
        shouldBreak: true,
        reason: result.reason,
        detail: result as BreakCondition,
      };
    }
    return { guard: 'LoopDetector', shouldBreak: false, reason: '', detail: result };
  };
}

/** Adapter: turns a CostCircuitBreaker into a Guard function. */
export function costGuard(breaker: CostCircuitBreaker): Guard {
  return (ctx: GuardContext): GuardDecision => {
    const result = breaker.recordCost(ctx.cost, ctx.toolName, ctx.timestamp);
    if (result.tripped) {
      return {
        guard: 'CostCircuitBreaker',
        shouldBreak: true,
        reason: result.reason ?? 'Cost budget exceeded',
        detail: result as TripResult,
      };
    }
    return { guard: 'CostCircuitBreaker', shouldBreak: false, reason: '', detail: result };
  };
}

/** Adapter: turns a StepBudget into a Guard function. */
export function stepGuard(budget: StepBudget): Guard {
  return (ctx: GuardContext): GuardDecision => {
    // Increment by the step count from context (ensures alignment)
    if (ctx.step > 0) {
      budget.increment(ctx.step - budget.count > 0 ? ctx.step - budget.count : 1);
    }
    const result = budget.check();
    if (result.exceeded) {
      return {
        guard: 'StepBudget',
        shouldBreak: true,
        reason: result.reason ?? 'Step budget exceeded',
        detail: result as BudgetCheckResult,
      };
    }
    return { guard: 'StepBudget', shouldBreak: false, reason: '', detail: result };
  };
}

/** Sentinel thrown when a circuit breaker trips. */
export class CircuitBreakerError extends Error {
  constructor(
    message: string,
    public readonly guard: string,
    public readonly detail: unknown
  ) {
    super(message);
    this.name = 'CircuitBreakerError';
  }
}
