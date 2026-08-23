/**
 * @agentwatch/circuit-breaker
 *
 * Framework-agnostic circuit breakers for AI agent runtimes.
 * Pluggable guards against infinite loops, cost overrun, step-limit
 * exhaustion, and per-tool-call timeouts.
 */

export {
  LoopDetector,
  type LoopDetectorConfig,
  type BreakCondition,
  type BreakConditionResult,
} from './loop-detector.js';
export {
  CostCircuitBreaker,
  type CostCircuitBreakerConfig,
  type CostRecord,
  type TripResult,
} from './cost-circuit-breaker.js';
export {
  StepBudget,
  type StepBudgetConfig,
  type BudgetCheckResult,
} from './step-budget.js';
export {
  TimeoutGuard,
  type TimeoutGuardConfig,
  type TimeoutResult,
} from './timeout-guard.js';
export {
  combineGuards,
  loopGuard,
  costGuard,
  stepGuard,
  CircuitBreakerError,
  type GuardContext,
  type GuardDecision,
  type Guard,
} from './combine.js';
