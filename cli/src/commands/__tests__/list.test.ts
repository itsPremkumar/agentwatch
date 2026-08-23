import { describe, it, expect } from 'vitest';
import { listCommand, fetchRuns } from '../../commands/list.js';
import type { ParsedArgs } from '../../utils/args.js';

describe('list command', () => {
  it('should fetch runs with empty results', async () => {
    const runs = await fetchRuns();
    expect(runs).toEqual([]);
  });

  it('should format list output with no runs', async () => {
    const originalLog = console.log;
    const calls: string[] = [];
    console.log = (...args: unknown[]) => calls.push(args.join(' '));

    const args: ParsedArgs = {
      command: 'list',
      args: [],
      flags: { 'db-path': './test.sqlite' },
      raw: ['list'],
    };

    await listCommand(args);
    console.log = originalLog;

    expect(calls.some((c) => c.includes('Listing runs'))).toBe(true);
    expect(calls.some((c) => c.includes('No runs found'))).toBe(true);
  });

  it('should show filter when status is provided', async () => {
    const originalLog = console.log;
    const calls: string[] = [];
    console.log = (...args: unknown[]) => calls.push(args.join(' '));

    const args: ParsedArgs = {
      command: 'list',
      args: [],
      flags: { status: 'running' },
      raw: ['list'],
    };

    await listCommand(args);
    console.log = originalLog;

    expect(calls.some((c) => c.includes('status=running'))).toBe(true);
  });
});
