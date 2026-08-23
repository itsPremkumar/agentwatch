import { describe, it, expect, beforeEach } from 'vitest';
import {
  combineGuards,
  loopGuard,
  costGuard,
  stepGuard,
  CircuitBreakerError,
  type Guard,
  type GuardContext,
} from '../src/combine.js';
import { LoopDetector } from '../src/loop-detector.js';
import { CostCircuitBreaker } from '../src/cost-circuit-breaker.js';
import { StepBudget } from '../src/step-budget.js';

describe('combine', () => {
  describe('combineGuards', () => {
    it('should return null when all guards pass', () => {
      const guards: Guard[] = [
        () => ({ guard: 'A', shouldBreak: false, reason: '', detail: null }),
        () => ({ guard: 'B', shouldBreak: false, reason: '', detail: null }),
      ];
      const ctx: GuardContext = { toolName: 'x', step: 1, cost: 0, timestamp: Date.now() };
      expect(combineGuards(guards)(ctx)).toBeNull();
    });

    it('should return the first guard that breaks', () => {
      const guards: Guard[] = [
        () => ({ guard: 'A', shouldBreak: false, reason: '', detail: null }),
        () => ({ guard: 'B', shouldBreak: true, reason: 'break!', detail: {} }),
        () => ({ guard: 'C', shouldBreak: true, reason: 'also break', detail: {} }),
      ];
      const ctx: GuardContext = { toolName: 'x', step: 1, cost: 0, timestamp: Date.now() };
      const result = combineGuards(guards)(ctx);
      expect(result).not.toBeNull();
      expect(result!.guard).toBe('B');
    });

    it('should handle empty guards array', () => {
      const ctx: GuardContext = { toolName: 'x', step: 1, cost: 0, timestamp: Date.now() };
      expect(combineGuards([])(ctx)).toBeNull();
    });
  });

  describe('loopGuard', () => {
    it('should return shouldBreak=false when no loop detected', () => {
      const detector = new LoopDetector();
      const guard = loopGuard(detector);
      const ctx: GuardContext = { toolName: 'toolA', step: 1, cost: 0, timestamp: 1000 };

      expect(guard(ctx).shouldBreak).toBe(false);
      expect(guard({ ...ctx, toolName: 'toolB' }).shouldBreak).toBe(false);
    });

    it('should return shouldBreak=true when loop detected', () => {
      const detector = new LoopDetector();
      const guard = loopGuard(detector);
      const ts = 1000;

      guard({ toolName: 'loop', step: 1, cost: 0, timestamp: ts });
      guard({ toolName: 'loop', step: 2, cost: 0, timestamp: ts });
      const result = guard({ toolName: 'loop', step: 3, cost: 0, timestamp: ts });
      expect(result.shouldBreak).toBe(true);
      expect(result.guard).toBe('LoopDetector');
    });
  });

  describe('costGuard', () => {
    it('should return shouldBreak=false when under budget', () => {
      const breaker = new CostCircuitBreaker({ budget: 1.0 });
      const guard = costGuard(breaker);
      const ctx: GuardContext = { toolName: 'toolA', step: 1, cost: 0.1, timestamp: 1000 };

      expect(guard(ctx).shouldBreak).toBe(false);
    });

    it('should return shouldBreak=true when budget exceeded', () => {
      const breaker = new CostCircuitBreaker({ budget: 0.5 });
      const guard = costGuard(breaker);
      const result = guard({
        toolName: 'expensive',
        step: 1,
        cost: 0.6,
        timestamp: 1000,
      });
      expect(result.shouldBreak).toBe(true);
      expect(result.guard).toBe('CostCircuitBreaker');
    });
  });

  describe('stepGuard', () => {
    it('should return shouldBreak=false when under limit', () => {
      const budget = new StepBudget({ maxSteps: 100 });
      const guard = stepGuard(budget);
      const result = guard({ toolName: 'toolA', step: 1, cost: 0, timestamp: 1000 });
      expect(result.shouldBreak).toBe(false);
    });

    it('should return shouldBreak=true when limit exceeded', () => {
      const budget = new StepBudget({ maxSteps: 2 });
      const guard = stepGuard(budget);
      guard({ toolName: 'toolA', step: 1, cost: 0, timestamp: 1000 });
      guard({ toolName: 'toolB', step: 2, cost: 0, timestamp: 1000 });
      const result = guard({ toolName: 'toolC', step: 3, cost: 0, timestamp: 1000 });
      expect(result.shouldBreak).toBe(true);
      expect(result.guard).toBe('StepBudget');
    });
  });

  describe('CircuitBreakerError', () => {
    it('should be an Error with guard and detail', () => {
      const err = new CircuitBreakerError('loop detected', 'LoopDetector', { count: 5 });
      expect(err).toBeInstanceOf(Error);
      expect(err.name).toBe('CircuitBreakerError');
      expect(err.message).toBe('loop detected');
      expect(err.guard).toBe('LoopDetector');
      expect(err.detail).toEqual({ count: 5 });
    });
  });
});
