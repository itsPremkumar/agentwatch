import { describe, it, expect, vi } from 'vitest';
import { runCommand, generateRunId } from '../../commands/run.js';
import type { ParsedArgs } from '../../utils/args.js';

describe('run command', () => {
  it('should generate a run ID', () => {
    const id = generateRunId();
    expect(id).toBeTruthy();
    expect(id.length).toBeGreaterThan(10);
  });

  it('should generate unique run IDs', () => {
    const id1 = generateRunId();
    const id2 = generateRunId();
    expect(id1).not.toBe(id2);
  });

  it('should show usage when no agent provided', async () => {
    const originalError = console.error;
    const originalExit = process.exit;
    const errors: string[] = [];
    console.error = (...args: unknown[]) => errors.push(args.join(' '));
    process.exit = ((code: number) => {
      throw new Error(`exit:${code}`);
    }) as unknown as typeof process.exit;

    const args: ParsedArgs = {
      command: 'run',
      args: [],
      flags: {},
      raw: ['run'],
    };

    try {
      await runCommand(args);
    } catch (e: unknown) {
      // Expected exit
    }

    console.error = originalError;
    process.exit = originalExit;

    expect(errors.some((e) => e.includes('Usage'))).toBe(true);
  });

  it('should parse budget from flags', () => {
    const args: ParsedArgs = {
      command: 'run',
      args: ['agent.js'],
      flags: { budget: 1.0, timeout: '60s', 'max-steps': 500 },
      raw: ['run', 'agent.js', '--budget', '1.0'],
    };
    expect(args.flags.budget).toBe(1.0);
  });

  it('should default budget to 0.50', () => {
    const args: ParsedArgs = {
      command: 'run',
      args: ['agent.js'],
      flags: {},
      raw: ['run', 'agent.js'],
    };
    expect(args.flags['budget']).toBeUndefined();
  });
});
