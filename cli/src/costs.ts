/**
 * @agentwatch/cli — Cost tracking store.
 *
 * Records per-run spend (token × price) and persists to the run's SQLite
 * agent_log so `taskwatch cost` can report.
 */
import { openDb } from "@agentwatch/core";
import { resolve, join, dirname } from "node:path";
import { homedir } from "node:os";
import { mkdirSync } from "node:fs";

export interface TokenUsage {
  input: number;
  output: number;
  cacheRead?: number;
  cacheWrite?: number;
}

export interface ModelPricing {
  input: number;
  output: number;
  cacheRead?: number;
  cacheWrite?: number;
}

export interface CostEntry {
  runId: string;
  step: number;
  model: string;
  tokens: TokenUsage;
  cost: number;
  ts: number;
}

export class CostStore {
  #db: ReturnType<typeof openDb>;

  constructor(dbPath: string) {
    const dir = dirname(dbPath);
    try { mkdirSync(dir, { recursive: true }); } catch { /* dir may already exist */ }
    this.#db = openDb(dbPath);
    this.#db.exec(`
      CREATE TABLE IF NOT EXISTS cost_log (
        id        INTEGER PRIMARY KEY AUTOINCREMENT,
        run_id    TEXT NOT NULL,
        step      INTEGER NOT NULL,
        model     TEXT NOT NULL,
        tokens    TEXT NOT NULL,
        cost      REAL NOT NULL,
        ts        INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_cost_run ON cost_log(run_id);
    `);
  }

  record(entry: Omit<CostEntry, "ts"> & { ts?: number }): void {
    const stmt = this.#db.prepare(
      "INSERT INTO cost_log (run_id, step, model, tokens, cost, ts) VALUES (?, ?, ?, ?, ?, ?)",
    );
    stmt.run(
      entry.runId,
      entry.step,
      entry.model,
      JSON.stringify(entry.tokens),
      entry.cost,
      entry.ts ?? Date.now(),
    );
  }

  /** Compute cost from tokens + pricing and record it. */
  recordFromTokens(
    runId: string,
    step: number,
    model: string,
    tokens: TokenUsage,
    prices: ModelPricing,
  ): number {
    const cost = this.computeCost(tokens, prices);
    this.record({ runId, step, model, tokens, cost });
    return cost;
  }

  computeCost(tokens: TokenUsage, prices: ModelPricing): number {
    return (
      (tokens.input * prices.input +
        tokens.output * prices.output +
        (tokens.cacheRead ?? 0) * (prices.cacheRead ?? 0) +
        (tokens.cacheWrite ?? 0) * (prices.cacheWrite ?? 0)) /
      1_000_000
    );
  }

  getRunCosts(runId: string): CostEntry[] {
    const rows = this.#db.prepare(
      "SELECT run_id, step, model, tokens, cost, ts FROM cost_log WHERE run_id = ? ORDER BY ts ASC",
    ).all(runId) as Array<{
      run_id: string;
      step: number;
      model: string;
      tokens: string;
      cost: number;
      ts: number;
    }>;
    return rows.map((r) => ({
      runId: r.run_id,
      step: r.step,
      model: r.model,
      tokens: JSON.parse(r.tokens),
      cost: r.cost,
      ts: r.ts,
    }));
  }

  get totalSpent(): number {
    const row = this.#db
      .prepare("SELECT SUM(cost) as total FROM cost_log")
      .get() as { total: number | null } | null | undefined;
    return (row && row.total) || 0;
  }

  getRunTotal(runId: string): number {
    const row = this.#db
      .prepare("SELECT SUM(cost) as total FROM cost_log WHERE run_id = ?")
      .get(runId) as { total: number | null } | null | undefined;
    return (row && row.total) || 0;
  }

  getAllRuns(): Array<{ runId: string; total: number; entries: number }> {
    const rows = this.#db
      .prepare(
        "SELECT run_id, SUM(cost) as total, COUNT(*) as cnt FROM cost_log GROUP BY run_id ORDER BY total DESC",
      )
      .all() as Array<{ run_id: string; total: number | null; cnt: number }>;
    return rows.map((r) => ({ runId: r.run_id, total: r.total ?? 0, entries: r.cnt }));
  }

  close(): void {
    this.#db.close();
  }
}

export function resolveDbPath(runId?: string, explicit?: string): string {
  if (explicit) return resolve(explicit);
  const home = process.env.AGENTWATCH_HOME ?? join(homedir(), ".agentwatch");
  const name = runId ? `${runId}.sqlite` : "cost.sqlite";
  return resolve(join(home, name));
}
