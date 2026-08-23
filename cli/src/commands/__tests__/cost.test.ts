import { describe, it, expect, vi } from 'vitest';
import { costCommand, computeCostSummary } from '../../commands/cost.js';
import type { ParsedArgs } from '../../utils/args.js';

describe('cost command', () => {
  it('should compute cost summary with empty results', async () => {
    const summary = await computeCostSummary();
    expect(summary.totalRuns).toBe(0);
    expect(summary.totalSpent).toBe(0);
    expect(summary.entries).toEqual([]);
  });

  it('should format cost report output', async () => {
    const originalLog = console.log;
    const calls: string[] = [];
    console.log = (...args: unknown[]) => calls.push(args.join(' '));

    const args: ParsedArgs = {
      command: 'cost',
      args: [],
      flags: { 'db-path': './test.sqlite' },
      raw: ['cost'],
    };

    await costCommand(args);
    console.log = originalLog;

    expect(calls.some((c) => c.includes('Cost report'))).toBe(true);
    expect(calls.some((c) => c.includes('./test.sqlite'))).toBe(true);
  });

  it('should handle zero total budget gracefully', async () => {
    const originalLog = console.log;
    const calls: string[] = [];
    console.log = (...args: unknown[]) => calls.push(args.join(' '));

    const args: ParsedArgs = {
      command: 'cost',
      args: [],
      flags: {},
      raw: ['cost'],
    };

    await costCommand(args);
    console.log = originalLog;

    // Should not crash with division by zero
    expect(calls.some((c) => c.includes('utilization'))).toBe(true);
  });

  it('should use default db path when not specified', async () => {
    const originalLog = console.log;
    const calls: string[] = [];
    console.log = (...args: unknown[]) => calls.push(args.join(' '));

    const args: ParsedArgs = {
      command: 'cost',
      args: [],
      flags: {},
      raw: ['cost'],
    };

    await costCommand(args);
    console.log = originalLog;

    expect(calls.some((c) => c.includes('agentwatch.sqlite'))).toBe(true);
  });

  it('should handle runId flag', async () => {
    const originalLog = console.log;
    const calls: string[] = [];
    console.log = (...args: unknown[]) => calls.push(args.join(' '));

    const args: ParsedArgs = {
      command: 'cost',
      args: [],
      flags: { runId: 'run-123' },
      raw: ['cost', '--runId', 'run-123'],
    };

    await costCommand(args);
    console.log = originalLog;

    expect(calls.some((c) => c.includes('Cost report'))).toBe(true);
  });
});
