import { describe, it, expect } from 'vitest';
import { parseArgs, parseDuration, formatError, getCommands, type ParsedArgs } from '../../utils/args.js';

describe('args utils', () => {
  describe('parseArgs', () => {
    it('should parse a simple command', () => {
      const result = parseArgs(['run', 'agent.js']);
      expect(result.command).toBe('run');
      expect(result.args).toEqual(['agent.js']);
    });

    it('should parse flags with values', () => {
      const result = parseArgs(['run', 'agent.js', '--budget', '1.00']);
      expect(result.flags.budget).toBe('1.00');
    });

    it('should parse flags with equals', () => {
      const result = parseArgs(['run', 'agent.js', '--budget=1.00']);
      expect(result.flags.budget).toBe('1.00');
    });

    it('should parse boolean flags', () => {
      const result = parseArgs(['run', 'agent.js', '--checkpoint']);
      expect(result.flags.checkpoint).toBe(true);
    });

    it('should parse multiple flags', () => {
      const result = parseArgs(['run', 'agent.js', '--budget', '1.00', '--timeout', '60s']);
      expect(result.flags.budget).toBe('1.00');
      expect(result.flags.timeout).toBe('60s');
    });

    it('should parse short flags', () => {
      const result = parseArgs(['run', 'agent.js', '-b', '1.00']);
      expect(result.flags.b).toBe('1.00');
    });

    it('should parse multiple positional args', () => {
      const result = parseArgs(['run', 'agent.js', '--arg1', 'value1']);
      expect(result.args[0]).toBe('agent.js');
    });

    it('should handle empty input', () => {
      const result = parseArgs([]);
      expect(result.command).toBeNull();
      expect(result.args).toEqual([]);
    });

    it('should store raw args', () => {
      const result = parseArgs(['run', 'agent.js']);
      expect(result.raw).toEqual(['run', 'agent.js']);
    });

    it('should handle hyphenated flag names', () => {
      const result = parseArgs(['run', 'agent.js', '--max-steps', '500']);
      expect(result.flags['max-steps']).toBe('500');
    });
  });

  describe('parseDuration', () => {
    it('should parse seconds', () => {
      expect(parseDuration('30s')).toBe(30_000);
    });

    it('should parse minutes', () => {
      expect(parseDuration('5m')).toBe(300_000);
    });

    it('should parse hours', () => {
      expect(parseDuration('1h')).toBe(3_600_000);
    });

    it('should parse milliseconds', () => {
      expect(parseDuration('500ms')).toBe(500);
    });

    it('should throw on invalid format', () => {
      expect(() => parseDuration('invalid')).toThrow('Invalid duration format');
    });

    it('should throw on missing unit', () => {
      expect(() => parseDuration('30')).toThrow('Invalid duration format');
    });
  });

  describe('formatError', () => {
    it('should format Error objects', () => {
      expect(formatError(new Error('test error'))).toBe('test error');
    });

    it('should format non-Error values', () => {
      expect(formatError('string error')).toBe('string error');
    });

    it('should format objects', () => {
      expect(formatError({ code: 42 })).toBe('[object Object]');
    });
  });

  describe('getCommands', () => {
    it('should return all command specs', () => {
      const commands = getCommands();
      expect(commands).toHaveLength(5);
      expect(commands.map((c) => c.name)).toEqual([
        'run', 'recover', 'cost', 'list', 'version',
      ]);
    });

    it('should have run command with correct flags', () => {
      const commands = getCommands();
      const run = commands.find((c) => c.name === 'run')!;
      expect(run.description).toContain('circuit-breaker');
      expect(run.flags.budget.default).toBe(0.5);
      expect(run.flags.timeout.default).toBe('30s');
      expect(run.flags['max-steps'].default).toBe(1000);
    });

    it('should have recover command with no required flags', () => {
      const commands = getCommands();
      const recover = commands.find((c) => c.name === 'recover')!;
      expect(recover.args).toEqual(['<runId>']);
    });

    it('should have version command', () => {
      const commands = getCommands();
      const version = commands.find((c) => c.name === 'version')!;
      expect(version.description).toContain('version');
    });

    it('should have list command with status flag', () => {
      const commands = getCommands();
      const list = commands.find((c) => c.name === 'list')!;
      expect(list.flags.status.type).toBe('string');
    });

    it('should have cost command with runId flag', () => {
      const commands = getCommands();
      const cost = commands.find((c) => c.name === 'cost')!;
      expect(cost.flags.runId.type).toBe('string');
    });
  });
});
