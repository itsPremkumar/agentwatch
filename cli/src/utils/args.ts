/**
 * Argument parser for taskwatch CLI.
 */

export interface CommandSpec {
  name: string;
  description: string;
  args: string[];
  flags: Record<string, { type: 'string' | 'number' | 'boolean'; default?: unknown; description: string }>;
}

export interface ParsedArgs {
  command: string | null;
  args: string[];
  flags: Record<string, unknown>;
  raw: string[];
}

const COMMANDS: CommandSpec[] = [
  {
    name: 'run',
    description: 'Run an agent with circuit-breaker instrumentation',
    args: ['<agent>'],
    flags: {
      budget: { type: 'number', default: 0.5, description: 'Cost budget in USD' },
      timeout: { type: 'string', default: '30s', description: 'Per-tool timeout (e.g. 30s, 5m)' },
      'max-steps': { type: 'number', default: 1000, description: 'Maximum steps' },
      loop: { type: 'number', default: 3, description: 'Loop detection threshold' },
      checkpoint: { type: 'boolean', default: true, description: 'Enable checkpointing' },
      'db-path': { type: 'string', default: './agentwatch.sqlite', description: 'SQLite database path' },
    },
  },
  {
    name: 'recover',
    description: 'Recover a crashed agent run from its last checkpoint',
    args: ['<runId>'],
    flags: {
      'db-path': { type: 'string', default: './agentwatch.sqlite', description: 'SQLite database path' },
    },
  },
  {
    name: 'cost',
    description: 'Show cost summary for runs',
    args: [],
    flags: {
      runId: { type: 'string', description: 'Specific run ID (omit for all)' },
      'db-path': { type: 'string', default: './agentwatch.sqlite', description: 'SQLite database path' },
    },
  },
  {
    name: 'list',
    description: 'List all agent runs',
    args: [],
    flags: {
      status: { type: 'string', description: 'Filter by status' },
      'db-path': { type: 'string', default: './agentwatch.sqlite', description: 'SQLite database path' },
    },
  },
  {
    name: 'version',
    description: 'Show version information',
    args: [],
    flags: {},
  },
];

export function getCommands(): CommandSpec[] {
  return COMMANDS;
}

/**
 * Parse a duration string (e.g. "30s", "5m", "1h") into milliseconds.
 */
export function parseDuration(input: string): number {
  const match = input.match(/^(\d+)(ms|s|m|h)$/);
  if (!match) {
    throw new Error(`Invalid duration format: ${input}. Expected e.g. "30s", "5m", "1h"`);
  }
  const value = Number.parseInt(match[1]!);
  const unit = match[2]!;
  const multipliers: Record<string, number> = {
    ms: 1,
    s: 1000,
    m: 60_000,
    h: 3_600_000,
  };
  return value * (multipliers[unit] ?? 0);
}

/**
 * Parse command-line arguments into command, positional args, and flags.
 */
export function parseArgs(argv: string[]): ParsedArgs {
  const raw = [...argv];
  const args: string[] = [];
  const flags: Record<string, unknown> = {};
  let command: string | null = null;

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]!;

    // Check if it's a flag
    if (token.startsWith('--')) {
      const flagPart = token.slice(2);
      const eqIdx = flagPart.indexOf('=');

      if (eqIdx >= 0) {
        const key = flagPart.slice(0, eqIdx);
        const val = flagPart.slice(eqIdx + 1);
        flags[key] = val;
      } else {
        // Boolean flag (or next token is the value)
        const next = argv[i + 1];
        if (next && !next.startsWith('--')) {
          flags[flagPart] = next;
          i++;
        } else {
          flags[flagPart] = true;
        }
      }
    } else if (token.startsWith('-') && token.length > 1) {
      // Short flag
      const flagPart = token.slice(1);
      const next = argv[i + 1];
      if (next && !next.startsWith('-')) {
        flags[flagPart] = next;
        i++;
      } else {
        flags[flagPart] = true;
      }
    } else {
      // Positional argument
      if (!command) {
        command = token;
      } else {
        args.push(token);
      }
    }
  }

  return { command, args, flags, raw };
}

/**
 * Format an error message for CLI output.
 */
export function formatError(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}
