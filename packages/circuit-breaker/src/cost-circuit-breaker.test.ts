import { describe, it, expect, beforeEach } from 'vitest';
import {
  CostCircuitBreaker,
  type CostCircuitBreakerConfig,
  type TripResult,
} from '../src/cost-circuit-breaker.js';

describe('CostCircuitBreaker', () => {
  let breaker: CostCircuitBreaker;

  beforeEach(() => {
    breaker = new CostCircuitBreaker({ budget: 1.0 });
  });

  it('should be created with default config ($0.50 budget)', () => {
    const b = new CostCircuitBreaker();
    expect(b.total).toBe(0);
    expect(b.check().tripped).toBe(false);
  });

  it('should be created with custom config', () => {
    const b = new CostCircuitBreaker({ budget: 2.5 });
    expect(b.check().totalCost).toBe(0);
  });

  it('should throw on zero or negative budget', () => {
    expect(() => new CostCircuitBreaker({ budget: 0 })).toThrow('budget must be > 0');
    expect(() => new CostCircuitBreaker({ budget: -1 })).toThrow('budget must be > 0');
  });

  it('should not trip below budget', () => {
    const result = breaker.recordCost(0.1, 'toolA');
    expect(result.tripped).toBe(false);
    expect(result.totalCost).toBe(0.1);
    expect(result.remainingBudget).toBe(0.9);
  });

  it('should trip when cost reaches exactly the budget', () => {
    const result = breaker.recordCost(1.0, 'toolA');
    expect(result.tripped).toBe(true);
    expect(result.reason).toContain('exceeded');
  });

  it('should trip when cost exceeds budget', () => {
    breaker.recordCost(0.5, 'toolA');
    const result = breaker.recordCost(0.6, 'toolB');
    expect(result.tripped).toBe(true);
    expect(result.totalCost).toBe(1.1);
  });

  it('should accumulate costs across multiple calls', () => {
    breaker.recordCost(0.1, 'toolA');
    breaker.recordCost(0.2, 'toolB');
    breaker.recordCost(0.3, 'toolC');
    expect(breaker.total).toBeCloseTo(0.6, 10);
    expect(breaker.check().tripped).toBe(false);
  });

  it('should store records with metadata', () => {
    const meta = { model: 'gpt-4', tokens: 500 };
    breaker.recordCost(0.5, 'toolA', Date.now(), meta);
    const records = breaker.getRecords();
    expect(records).toHaveLength(1);
    expect(records[0]!.source).toBe('toolA');
    expect(records[0]!.amount).toBe(0.5);
    expect(records[0]!.metadata).toEqual(meta);
  });

  it('should short-circuit after tripped without auto-reset', () => {
    breaker.recordCost(1.0, 'toolA');
    expect(breaker.check().tripped).toBe(true);

    // Another call should not record
    const result = breaker.recordCost(100, 'toolB');
    expect(result.tripped).toBe(true);
    expect(breaker.total).toBe(1.0); // total unchanged
  });

  it('should auto-reset after grace period when enabled', () => {
    const b = new CostCircuitBreaker({
      budget: 0.5,
      autoReset: true,
      resetGraceMs: 1000,
    });

    const t0 = 1000;
    b.recordCost(0.5, 'toolA', t0);
    expect(b.check().tripped).toBe(true);

    // Still tripped within grace period
    const r1 = b.recordCost(0.1, 'toolB', t0 + 500);
    expect(r1.tripped).toBe(true);

    // After grace period, auto-resets
    const r2 = b.recordCost(0.1, 'toolB', t0 + 1500);
    expect(r2.tripped).toBe(false);
    expect(b.total).toBe(0.1);
  });

  it('should throw on negative amount', () => {
    expect(() => breaker.recordCost(-0.1, 'toolA')).toThrow(
      'amount must be a non-negative number'
    );
  });

  it('should throw on non-string source', () => {
    expect(() => breaker.recordCost(0.1, '')).toThrow(
      'source must be a non-empty string'
    );
  });

  it('should throw on resetGraceMs <= 0 when autoReset is true', () => {
    expect(() => new CostCircuitBreaker({ autoReset: true, resetGraceMs: 0 })).toThrow(
      'resetGraceMs must be > 0'
    );
  });

  it('should reset correctly', () => {
    breaker.recordCost(0.5, 'toolA');
    breaker.recordCost(0.3, 'toolB');
    breaker.reset();
    expect(breaker.total).toBe(0);
    expect(breaker.check().tripped).toBe(false);
    expect(breaker.getRecords()).toHaveLength(0);
  });

  it('should check without recording', () => {
    breaker.recordCost(0.5, 'toolA');
    const result = breaker.check();
    expect(result.totalCost).toBe(0.5);
    expect(result.remainingBudget).toBe(0.5);
    expect(result.tripped).toBe(false);
  });

  it('should handle zero-cost records', () => {
    const result = breaker.recordCost(0, 'noop');
    expect(result.tripped).toBe(false);
    expect(result.totalCost).toBe(0);
  });

  it('should include timestamp in records', () => {
    const ts = 1234567890;
    breaker.recordCost(0.1, 'toolA', ts);
    expect(breaker.getRecords()[0]!.timestamp).toBe(ts);
  });

  it('should tripReason mention the budget and source', () => {
    const result = breaker.recordCost(1.0, 'expensive-tool');
    expect(result.reason!).toContain('1.00');
    expect(result.reason!).toContain('expensive-tool');
  });
});
