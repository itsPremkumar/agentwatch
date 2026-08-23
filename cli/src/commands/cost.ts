/**
 * `taskwatch cost` command.
 *
 * Shows cost summary for runs, optionally filtered by runId.
 */

import type { ParsedArgs } from '../utils/args.js';

export interface CostEntry {
  runId: string;
  agentName: string;
  totalCost: number;
  budget: number;
  status: string;
  createdAt: number;
  endedAt?: number;
}

export interface CostSummary {
  totalRuns: number;
  totalSpent: number;
  totalBudget: number;
  entries: CostEntry[];
}

export async function costCommand(args: ParsedArgs): Promise<void> {
  const runId = args.flags.runId as string | undefined;
  const dbPath = (args.flags['db-path'] as string) ?? './agentwatch.sqlite';

  console.log('[taskwatch] Cost report');
  console.log(`[taskwatch] Database: ${dbPath}`);

  const summary = await computeCostSummary(runId, dbPath);

  const header = 'Run ID'.padEnd(20) + 'Agent'.padEnd(20) + 'Cost'.padEnd(12) + 'Budget'.padEnd(12) + 'Status'.padEnd(12);
  console.log(`\n${header}`);
  console.log('─'.repeat(80));

  for (const entry of summary.entries) {
    const line =
      entry.runId.slice(0, 12).padEnd(20) +
      entry.agentName.padEnd(20) +
      (entry.totalCost.toFixed(4) + ' USD').padEnd(12) +
      (entry.budget.toFixed(2) + ' USD').padEnd(12) +
      entry.status.padEnd(12);
    console.log(line);
  }

  if (summary.entries.length === 0) {
    console.log('  No runs found.');
  }

  console.log('─'.repeat(80));
  console.log(`Total runs: ${summary.totalRuns}`);
  console.log(`Total spent: $${summary.totalSpent.toFixed(4)}`);
  console.log(`Total budget: $${summary.totalBudget.toFixed(2)}`);
  const util = summary.totalBudget > 0
    ? (summary.totalSpent / summary.totalBudget * 100).toFixed(1)
    : '0.0';
  console.log(`Budget utilization: ${util}%`);
}

/**
 * Computes cost summary from SQLite database.
 * In production, this queries the agent_log and wave_checkpoints tables.
 */
export async function computeCostSummary(runId?: string, dbPath?: string): Promise<CostSummary> {
  void runId;
  void dbPath;
  // Stub — in production, query SQLite
  return {
    totalRuns: 0,
    totalSpent: 0,
    totalBudget: 0,
    entries: [],
  };
}

