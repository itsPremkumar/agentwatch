#!/usr/bin/env node
/**
 * taskwatch CLI entry point.
 *
 * Usage:
 *   taskwatch run <agent> [options]
 *   taskwatch recover <runId> [options]
 *   taskwatch cost [--runId <id>]
 *   taskwatch list [--status <status>]
 *   taskwatch version
 */

import { runCommand } from './commands/run.js';
import { recoverCommand } from './commands/recover.js';
import { costCommand } from './commands/cost.js';
import { listCommand } from './commands/list.js';
import { versionCommand } from './commands/version.js';
import { parseArgs, formatError, type ParsedArgs } from './utils/args.js';

const helpText = `
taskwatch — AgentWatch CLI

Usage:
  taskwatch <command> [args] [options]

Commands:
  run <agent>     Run an agent with circuit-breaker instrumentation
  recover <runId> Recover a crashed agent from its last checkpoint
  cost            Show cost summary for runs
  list            List all agent runs
  version         Show version information
  help            Show this help message

Options:
  --budget <num>      Cost budget in USD (default: 0.50)
  --timeout <dur>     Per-tool timeout, e.g. 30s, 5m, 1h (default: 30s)
  --max-steps <num>   Maximum steps (default: 1000)
  --loop <num>        Loop detection threshold (default: 3)
  --db-path <path>    SQLite database path (default: ./agentwatch.sqlite)
  --status <status>   Filter runs by status (for 'list' command)
  --runId <id>        Specific run ID (for 'cost' command)

Examples:
  taskwatch run ./my-agent.js --budget 0.50 --timeout 30s
  taskwatch recover run-abc123
  taskwatch cost --runId run-abc123
  taskwatch list --status running
`;

async function main(): Promise<void> {
  const argv = process.argv.slice(2);

  // Show help if no command or help flag
  if (argv.length === 0 || argv[0] === '--help' || argv[0] === 'help') {
    console.log(helpText);
    return;
  }

  const parsed = parseArgs(argv);

  if (!parsed.command) {
    console.log(helpText);
    return;
  }

  const handlers: Record<string, (args: ParsedArgs) => Promise<void>> = {
    run: runCommand,
    recover: recoverCommand,
    cost: costCommand,
    list: listCommand,
    version: versionCommand,
  };

  const handler = handlers[parsed.command];
  if (!handler) {
    console.error(`Unknown command: ${parsed.command}`);
    console.log(helpText);
    process.exit(1);
  }

  try {
    await handler(parsed);
  } catch (err) {
    console.error(`[taskwatch] ${formatError(err)}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('[taskwatch] Fatal error:', err);
  process.exit(1);
});
