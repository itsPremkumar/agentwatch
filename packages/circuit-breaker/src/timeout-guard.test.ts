import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { TimeoutGuard, type TimeoutGuardConfig } from '../src/timeout-guard.js';

describe('TimeoutGuard', () => {
  let guard: TimeoutGuard;

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should be created with default config (30s)', () => {
    const g = new TimeoutGuard();
    expect(g.timedOut).toBe(false);
    g.dispose();
  });

  it('should be created with custom timeout', () => {
    const g = new TimeoutGuard({ timeoutMs: 5000 });
    expect(g['config'].timeoutMs).toBe(5000);
    g.dispose();
  });

  it('should throw on timeoutMs <= 0', () => {
    expect(() => new TimeoutGuard({ timeoutMs: 0 })).toThrow('timeoutMs must be > 0');
    expect(() => new TimeoutGuard({ timeoutMs: -1 })).toThrow('timeoutMs must be > 0');
  });

  it('should provide an AbortSignal', () => {
    guard = new TimeoutGuard({ timeoutMs: 1000 });
    expect(guard.signal).toBeInstanceOf(AbortSignal);
    expect(guard.signal.aborted).toBe(false);
    guard.dispose();
  });

  it('should not time out when operation completes in time', async () => {
    guard = new TimeoutGuard({ timeoutMs: 5000 });
    const result = await guard.run(async () => {
      return 'done';
    });
    expect(result).toBe('done');
    guard.dispose();
  });

  it('should time out when operation exceeds the limit', async () => {
    vi.useFakeTimers();
    guard = new TimeoutGuard({ timeoutMs: 100 });

    const promise = guard.run(async (signal) => {
      return new Promise<string>((resolve) => {
        // Simulate a long operation
        const timer = setTimeout(() => {
          resolve('completed');
        }, 200);
        signal.addEventListener('abort', () => {
          clearTimeout(timer);
        });
      });
    });

    vi.advanceTimersByTime(150);
    const result = await promise;
    expect(result).toHaveProperty('timedOut', true);
    expect(result).toHaveProperty('error');
    expect((result as any).error.message).toContain('timed out');
    guard.dispose();
  });

  it('should clearTimeout after successful completion', async () => {
    vi.useFakeTimers();
    guard = new TimeoutGuard({ timeoutMs: 5000 });

    await guard.run(async () => 'ok');
    // Should not have aborted
    expect(guard.timedOut).toBe(false);

    // Advance far past the timeout — should not abort since cleared
    vi.advanceTimersByTime(10000);
    expect(guard.timedOut).toBe(false);
    guard.dispose();
  });

  it('should clear timer with clearTimeout()', () => {
    guard = new TimeoutGuard({ timeoutMs: 60000 });
    guard.clearTimeout();
    expect(guard['timer']).toBeUndefined();
    guard.dispose();
  });

  it('should abort with abort() method', () => {
    guard = new TimeoutGuard({ timeoutMs: 60000 });
    expect(guard.timedOut).toBe(false);
    guard.abort();
    expect(guard.timedOut).toBe(true);
  });

  it('should dispose without errors', () => {
    guard = new TimeoutGuard({ timeoutMs: 1000 });
    expect(() => guard.dispose()).not.toThrow();
    expect(guard.timedOut).toBe(true);
  });

  it('should run operation that rejects with non-timeout error', async () => {
    guard = new TimeoutGuard({ timeoutMs: 5000 });
    const result = await guard.run(async () => {
      throw new Error('network failure');
    });
    expect(result).toHaveProperty('timedOut', false);
    expect(result).toHaveProperty('error');
    expect((result as any).error.message).toBe('network failure');
    guard.dispose();
  });

  it('should report elapsed time on error', async () => {
    vi.useFakeTimers();
    guard = new TimeoutGuard({ timeoutMs: 5000 });

    const promise = guard.run(async () => {
      throw new Error('fail');
    });
    vi.advanceTimersByTime(100);
    const result = await promise;
    expect(result).toHaveProperty('elapsed');
    expect((result as any).elapsed).toBeGreaterThanOrEqual(0);
    guard.dispose();
  });
});
