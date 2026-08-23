import { describe, it, expect, vi } from 'vitest';
import { recoverCommand, listCheckpoints } from '../../commands/recover.js';
import type { ParsedArgs } from '../../utils/args.js';

describe('recover command', () => {
  it('should list checkpoints returning empty array', async () => {
    const checkpoints = await listCheckpoints();
    expect(checkpoints).toEqual([]);
  });

  it('should show usage when no runId provided', async () => {
    const originalError = console.error;
    const originalExit = process.exit;
    const errors: string[] = [];
    console.error = (...args: unknown[]) => errors.push(args.join(' '));
    process.exit = ((code: number) => { throw new Error(`exit:${code}`); }) as any;

    const args: ParsedArgs = {
      command: 'recover',
      args: [],
      flags: {},
      raw: ['recover'],
    };

    try {
      await recoverCommand(args);
    } catch (e: any) {
      // Expected exit
    }

    console.error = originalError;
    process.exit = originalExit;

    expect(errors.some((e) => e.includes('Usage'))).toBe(true);
  });

  it('should handle recovery with no checkpoints', async () => {
    const originalLog = console.log;
    const originalError = console.error;
    const originalExit = process.exit;
    const logs: string[] = [];
    const errors: string[] = [];
    console.log = (...args: unknown[]) => logs.push(args.join(' '));
    console.error = (...args: unknown[]) => errors.push(args.join(' '));
    process.exit = ((code: number) => { throw new Error(`exit:${code}`); }) as any;

    const args: ParsedArgs = {
      command: 'recover',
      args: ['run-123'],
      flags: {},
      raw: ['recover', 'run-123'],
    };

    try {
      await recoverCommand(args);
    } catch (e: any) {
      // Expected exit when no checkpoints found
    }

    console.log = originalLog;
    console.error = originalError;
    process.exit = originalExit;

    expect(errors.some((e) => e.includes('No checkpoints found'))).toBe(true);
  });

  it('should log recovery info when runId provided', async () => {
    const originalLog = console.log;
    const originalError = console.error;
    const originalExit = process.exit;
    const logs: string[] = [];
    const errors: string[] = [];
    console.log = (...args: unknown[]) => logs.push(args.join(' '));
    console.error = (...args: unknown[]) => errors.push(args.join(' '));
    process.exit = ((code: number) => { throw new Error(`exit:${code}`); }) as any;

    const args: ParsedArgs = {
      command: 'recover',
      args: ['run-123'],
      flags: {},
      raw: ['recover', 'run-123'],
    };

    try {
      await recoverCommand(args);
    } catch (e: any) {
      // Expected exit when no checkpoints
    }

    console.log = originalLog;
    console.error = originalError;
    process.exit = originalExit;

    expect(logs.some((l) => l.includes('Recovering run:'))).toBe(true);
    expect(logs.some((l) => l.includes('run-123'))).toBe(true);
  });
});
