/**
 * `taskwatch list` command.
 *
 * Lists all agent runs with optional status filtering.
 */

import type { ParsedArgs } from '../utils/args.js';

export interface RunInfo {
  runId: string;
  agentName: string;
  status: string;
  createdAt: number;
  currentStep: number;
  maxSteps: number;
  cost: number;
  budget: number;
}

export async function listCommand(args: ParsedArgs): Promise<void> {
  const status = args.flags.status as string | undefined;
  const dbPath = (args.flags['db-path'] as string) ?? './agentwatch.sqlite';

  console.log('[taskwatch] Listing runs');
  if (status) console.log(`[taskwatch] Filter: status=${status}`);
  console.log(`[taskwatch] Database: ${dbPath}`);

  const runs = await fetchRuns(status, dbPath);

  const header = 'Run ID'.padEnd(20) + 'Agent'.padEnd(20) + 'Status'.padEnd(14) + 'Steps'.padEnd(16) + 'Cost'.padEnd(12);
  console.log(`\n${header}`);
  console.log('─'.repeat(80));

  for (const run of runs) {
    const stepStr = `${run.currentStep}/${run.maxSteps}`;
    const costStr = `$${run.cost.toFixed(4)}`;
    const line =
      run.runId.slice(0, 12).padEnd(20) +
      run.agentName.padEnd(20) +
      run.status.padEnd(14) +
      stepStr.padEnd(16) +
      costStr.padEnd(12);
    console.log(line);
  }

  if (runs.length === 0) {
    console.log('  No runs found.');
  }

  console.log('─'.repeat(80));
  console.log(`Total: ${runs.length} runs`);
}

/**
 * Fetches runs from SQLite database.
 * In production, this queries the agent_runs table.
 */
export async function fetchRuns(status?: string, dbPath?: string): Promise<RunInfo[]> {
  void status;
  void dbPath;
  // Stub — in production, query SQLite
  return [];
}

