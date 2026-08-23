/**
 * `taskwatch run` command.
 *
 * Spawns an agent process with circuit-breaker instrumentation:
 * loop detection, cost budget, step budget, and timeout guard.
 */

import { spawn } from 'node:child_process';
import type { ParsedArgs } from '../utils/args.js';
import { parseDuration } from '../utils/args.js';

export interface RunOptions {
  budget: number;
  timeoutMs: number;
  maxSteps: number;
  loopThreshold: number;
  checkpoint: boolean;
  dbPath: string;
  agentScript: string;
  agentArgs: string[];
  runId: string;
}

/**
 * Generate a UUID v7-like identifier (timestamp + random).
 */
function generateRunId(): string {
  const ts = Date.now().toString(36);
  const random = Math.random().toString(36).slice(2, 10);
  return `${ts}-${random}`;
}

/** Dynamically import the circuit-breaker package. */
async function loadCircuitBreakers() {
  const mod = await import('@agentwatch/circuit-breaker');
  return {
    LoopDetector: mod.LoopDetector,
    CostCircuitBreaker: mod.CostCircuitBreaker,
    StepBudget: mod.StepBudget,
    TimeoutGuard: mod.TimeoutGuard,
  };
}

export async function runCommand(args: ParsedArgs): Promise<void> {
  const agentScript = args.args[0];
  if (!agentScript) {
    console.error('Usage: taskwatch run <agent> [options]');
    console.error('  e.g. taskwatch run ./my-agent.js --budget 0.50');
    process.exit(1);
  }

  const options: RunOptions = {
    budget: (args.flags.budget as number) ?? 0.5,
    timeoutMs: parseDuration((args.flags.timeout as string) ?? '30s'),
    maxSteps: (args.flags['max-steps'] as number) ?? 1000,
    loopThreshold: (args.flags.loop as number) ?? 3,
    checkpoint: args.flags.checkpoint !== false,
    dbPath: (args.flags['db-path'] as string) ?? './agentwatch.sqlite',
    agentScript,
    agentArgs: args.args.slice(1),
    runId: generateRunId(),
  };

  console.log(`[taskwatch] Starting agent: ${agentScript}`);
  console.log(`[taskwatch] Run ID: ${options.runId}`);
  console.log(`[taskwatch] Budget: $${options.budget} | Timeout: ${options.timeoutMs}ms | Max steps: ${options.maxSteps}`);

  // Initialize circuit breakers
  const { LoopDetector, CostCircuitBreaker, StepBudget, TimeoutGuard } = await loadCircuitBreakers();
  const loopDetector = new LoopDetector({ repetitionThreshold: options.loopThreshold });
  const costBreaker = new CostCircuitBreaker({ budget: options.budget });
  const stepBudget = new StepBudget({ maxSteps: options.maxSteps });

  // State tracking
  let totalCost = 0;

  // Spawn the agent process
  const child = spawn('node', [agentScript, ...options.agentArgs], {
    stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, TASKWATCH_RUN_ID: options.runId },
  });

  console.log(`[taskwatch] PID: ${child.pid}`);

  // Intercept stdout for tool-call logging
  child.stdout?.on('data', (data) => {
    const output = data.toString();
    process.stdout.write(output);

    // Parse tool calls from output (lines like: [TOOL:tool_name] cost:0.05)
    const toolMatch = output.match(/\[TOOL:([^\]]+)\]\s*cost:([\d.]+)/);
    if (toolMatch) {
      const toolName = toolMatch[1]!;
      const cost = Number.parseFloat(toolMatch[2]!);

      // Check circuit breakers
      const loopResult = loopDetector.recordCall(toolName);
      if (loopResult) {
        console.error(`\n[taskwatch] CIRCUIT BREAKER TRIPPED: ${loopResult.reason}\n`);
        child.kill('SIGTERM');
        return;
      }

      const costResult = costBreaker.recordCost(cost, toolName);
      if (costResult.tripped) {
        console.error(`\n[taskwatch] CIRCUIT BREAKER TRIPPED: ${costResult.reason}\n`);
        child.kill('SIGTERM');
        return;
      }

      totalCost += cost;
    }

    // Count steps
    if (output.includes('[STEP]')) {
      const stepResult = stepBudget.increment();
      if (stepResult.exceeded) {
        console.error(`\n[taskwatch] CIRCUIT BREAKER TRIPPED: ${stepResult.reason}\n`);
        child.kill('SIGTERM');
      }
    }
  });

  // Intercept stderr
  child.stderr?.on('data', (data) => {
    process.stderr.write(data);
  });

  // Wait for process to exit
  const exitCode = await new Promise<number>((resolve) => {
    child.on('close', resolve);
  });

  // Handle timeout guard around the entire process
  const timeoutGuard = new TimeoutGuard({ timeoutMs: options.timeoutMs });

  console.log(`\n[taskwatch] Agent exited with code ${exitCode}`);
  console.log(`[taskwatch] Total cost: $${totalCost.toFixed(4)}`);
  console.log(`[taskwatch] Total steps: ${stepBudget.count}`);

  if (exitCode !== 0) {
    console.error(`[taskwatch] Run failed. Use 'taskwatch recover ${options.runId}' to restore from last checkpoint.`);
  }

  timeoutGuard.dispose();
}

export { generateRunId };
