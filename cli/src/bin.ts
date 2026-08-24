#!/usr/bin/env node
/**
 * taskwatch — CLI entry point.
 *
 * Usage:
 *   taskwatch run <script> [options]
 *   taskwatch recover <runId> [--checkpoint <tag>]
 *   taskwatch cost [options]
 *   taskwatch runs
 */
import { Command } from "commander";
import pc from "picocolors";
import { runCommand, recoverCommand, costCommand, runsCommand } from "./cli.js";
import { VERSION } from "./version.js";

const program = new Command();

program
  .name("taskwatch")
  .description("Instrument any agent with crash recovery + circuit breakers")
  .version(VERSION);

program
  .command("run")
  .description("Run an agent script with circuit breakers + checkpoints")
  .argument("<script>", "path to agent script (.js/.ts)")
  .option("--adapter <name>", "framework adapter", "generic")
  .option("--budget <usd>", "cost budget in USD (default 0.50)", (v) => parseFloat(v), 0.5)
  .option("--max-steps <n>", "max steps per run (default 1000)", (v) => parseInt(v, 10), 1000)
  .option("--timeout <dur>", "per-tool-call timeout (default 30s)", "30s")
  .option("--checkpoint-interval <n>", "auto-checkpoint every N steps (default 10)", (v) => parseInt(v, 10), 10)
  .option("--db <path>", "SQLite db path (default: temp)")
  .option("--dry-run", "print resolved options and exit", false)
  .action(runCommand);

program
  .command("recover")
  .description("Resume an agent from its last checkpoint")
  .argument("<runId>", "run id to recover")
  .option("--checkpoint <tag>", "specific checkpoint tag to recover (e.g. <runId>@3)")
  .option("--db <path>", "SQLite db path")
  .action(recoverCommand);

program
  .command("cost")
  .description("Show spending report")
  .option("--run <runId>", "costs for a specific run")
  .option("--all", "costs across all runs (default)", false)
  .option("--db <path>", "SQLite db path")
  .action(costCommand);

program
  .command("runs")
  .description("List recoverable runs (those with checkpoints)")
  .action(runsCommand);

program.on("SIGINT", () => process.exit(0));

const err = program.parseAsync(process.argv).then(
  () => undefined,
  (e: unknown) => {
    console.error(pc.red(String((e as Error)?.message ?? e)));
    process.exit(1);
  },
);
void err;
