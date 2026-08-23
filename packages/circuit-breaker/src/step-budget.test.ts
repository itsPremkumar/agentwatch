import { describe, it, expect, beforeEach } from 'vitest';
import { StepBudget, type StepBudgetConfig } from '../src/step-budget.js';

describe('StepBudget', () => {
  let budget: StepBudget;

  beforeEach(() => {
    budget = new StepBudget({ maxSteps: 100 });
  });

  it('should be created with default config (1000 steps)', () => {
    const b = new StepBudget();
    expect(b.count).toBe(0);
    expect(b.check().exceeded).toBe(false);
  });

  it('should be created with custom config', () => {
    const b = new StepBudget({ maxSteps: 50 });
    expect(b.count).toBe(0);
  });

  it('should throw on maxSteps <= 0', () => {
    expect(() => new StepBudget({ maxSteps: 0 })).toThrow('maxSteps must be > 0');
    expect(() => new StepBudget({ maxSteps: -1 })).toThrow('maxSteps must be > 0');
  });

  it('should increment step count', () => {
    const result = budget.increment();
    expect(result.stepCount).toBe(1);
    expect(budget.count).toBe(1);
  });

  it('should not exceed budget when under limit', () => {
    for (let i = 0; i < 99; i++) {
      const result = budget.increment();
      expect(result.exceeded).toBe(false);
    }
    expect(budget.count).toBe(99);
  });

  it('should report exceeded at the boundary', () => {
    for (let i = 0; i < 100; i++) {
      budget.increment();
    }
    // exactly 100 — not yet exceeded (> comparison)
    expect(budget.check().exceeded).toBe(false);

    // 101st step
    const result = budget.increment();
    expect(result.exceeded).toBe(true);
    expect(result.reason).toContain('101');
    expect(result.reason).toContain('100');
  });

  it('should support increment by more than 1', () => {
    budget.increment(5);
    expect(budget.count).toBe(5);
    expect(budget.check().remainingSteps).toBe(95);
  });

  it('should throw on non-integer amount', () => {
    expect(() => budget.increment(1.5)).toThrow('amount must be an integer');
  });

  it('should throw on negative amount', () => {
    expect(() => budget.increment(-1)).toThrow('amount must be non-negative');
  });

  it('should report remaining steps correctly', () => {
    budget.increment(30);
    const result = budget.check();
    expect(result.remainingSteps).toBe(70);
    expect(result.stepCount).toBe(30);
  });

  it('should reset correctly', () => {
    budget.increment(50);
    budget.reset();
    expect(budget.count).toBe(0);
    expect(budget.check().exceeded).toBe(false);
  });

  it('should check without incrementing', () => {
    budget.increment(5);
    const result = budget.check();
    expect(result.stepCount).toBe(5);
    expect(result.remainingSteps).toBe(95);
  });

  it('should never show negative remaining steps', () => {
    budget.increment(200);
    const result = budget.check();
    expect(result.remainingSteps).toBe(0);
  });
});
