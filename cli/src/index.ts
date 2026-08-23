/**
 * @taskwatch/cli
 *
 * CLI tool for running, recovering, and monitoring AI agents with
 * AgentWatch circuit-breaker instrumentation.
 *
 * Usage:
 *   taskwatch run <agent> [--budget 0.50] [--timeout 30s] [--max-steps 1000]
 *   taskwatch recover <runId>
 *   taskwatch cost [runId]
 */

export { runCommand } from './commands/run.js';
export { recoverCommand } from './commands/recover.js';
export { costCommand } from './commands/cost.js';
export { listCommand } from './commands/list.js';
export { versionCommand } from './commands/version.js';
export { parseArgs, type ParsedArgs, type CommandSpec } from './utils/args.js';
