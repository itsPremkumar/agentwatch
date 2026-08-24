/**
 * @agentwatch/cli — Command implementations.
 */
import pc from "picocolors";
import { spawnAgent, createAgentStateMachine, type RunOptions } from "./adapter.js";
import { CostStore, resolveDbPath } from "./costs.js";
import { recoverRun, listRecoverable } from "./recover.js";
import { parseDuration } from "./parseDuration.js";
import type { AdapterName } from "./adapter.js";

interface RunOpts {
  adapter?: string;
  budget: number;
  maxSteps: number;
  timeout: string;
  checkpointInterval: number;
  db?: string;
  dryRun?: boolean;
  script?: string;
  args?: string[];
}

export async function runCommand(script: string, opts: RunOpts): Promise<void> {
  const timeoutMs = parseDuration(opts.timeout);

  const runOpts: RunOptions = {
    script,
    adapter: (opts.adapter ?? "generic") as AdapterName,
    budget: opts.budget,
    maxSteps: opts.maxSteps,
    toolTimeoutMs: timeoutMs,
    autoCheckpointInterval: opts.checkpointInterval,
    args: opts.args ?? [],
    dbPath: opts.db,
  };

  if (opts.dryRun) {
    console.log(pc.cyan("taskwatch run (dry-run)"));
    console.log(JSON.stringify({ ...runOpts, script }, null, 2));
    return;
  }

  console.log(pc.cyan(`taskwatch: running ${script} (adapter=${runOpts.adapter})`));
  console.log(pc.gray(`  budget: $${runOpts.budget} · max-steps: ${runOpts.maxSteps} · timeout: ${runOpts.toolTimeoutMs}ms`));

  const { child, machine } = spawnAgent(runOpts);
  console.log(pc.gray(`  runId: ${machine.runId}`));

  // Print checkpoints as they arrive
  const db = machine.getDb();
  db?.exec?.("");

  const code = await new Promise<number | null>((resolve) => {
    child.on("exit", (code) => resolve(code ?? 0));
    child.on("error", () => resolve(1));
  });

  const finalState = machine.getState();
  console.log(
    pc.green(`taskwatch: run ${finalState.state}`) +
      ` · steps=${finalState.step} · cost=$0.0000`,
  );

  if (code !== 0) {
    console.log(pc.red(`  child exited with code ${code}`));
    machine.fail(`child exited ${code}`);
  }

  machine.complete();
  process.exit(code ?? 0);
}

interface RecoverOpts {
  checkpoint?: string;
  db?: string;
}

export async function recoverCommand(runId: string, opts: RecoverOpts): Promise<void> {
  try {
    const recovered = await recoverRun({ runId, checkpoint: opts.checkpoint, dbPath: opts.db });
    console.log(pc.cyan(`taskwatch: recovered run ${runId}`));
    console.log(pc.gray(`  checkpoint: ${recovered.checkpoint}`));
    console.log(`  state: ${recovered.state.state} · step: ${recovered.state.step}`);
    console.log(pc.gray(`  data: ${JSON.stringify(recovered.state.data).slice(0, 200)}`));
  } catch (e) {
    console.error(pc.red(String((e as Error)?.message ?? e)));
    process.exit(1);
  }
}

export async function costCommand(opts: { run?: string; all: boolean; db?: string }): Promise<void> {
  const dbPath = opts.db ?? resolveDbPath();
  const store = new CostStore(dbPath);
  try {
    if (opts.run && !opts.all) {
      const entries = store.getRunCosts(opts.run);
      const total = store.getRunTotal(opts.run);
      console.log(pc.cyan(`taskwatch: cost report for ${opts.run}`));
      console.log(pc.gray(`  ${entries.length} entries · total $${total.toFixed(4)}`));
      entries.forEach((e) => {
        console.log(`  [step ${e.step}] ${e.model} · $${e.cost.toFixed(5)}`);
      });
      return;
    }
    const runs = store.getAllRuns();
    const grand = store.totalSpent;
    console.log(pc.cyan(`taskwatch: cost report (all runs)`));
    console.log(pc.gray(`  ${runs.length} runs · total $${grand.toFixed(4)}`));
    runs.forEach((r) => {
      console.log(`  ${r.runId.slice(0, 8)}… · $${r.total.toFixed(5)} · ${r.entries} calls`);
    });
  } finally {
    store.close();
  }
}

export async function runsCommand(): Promise<void> {
  const recoverable = listRecoverable();
  console.log(pc.cyan(`taskwatch: recoverable runs (${recoverable.length})`));
  if (recoverable.length === 0) {
    console.log(pc.gray("  none"));
    return;
  }
  recoverable.forEach((id) => {
    console.log(`  ${id.slice(0, 8)}…`);
  });
}
