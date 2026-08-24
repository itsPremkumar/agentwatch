/**
 * @agentwatch/core — SQLite state machine + checkpoint/restart engine.
 *
 * Uses Node.js built-in `node:sqlite` (DatabaseSync), available in Node >= 22
 * with no native compilation required. Persistence is a real on-disk SQLite
 * file (WAL mode) keyed by UUIDv7 run id.
 */
import { createRequire } from "node:module";

// node:sqlite is an *experimental* builtin on Node 22. Under some test runners
// (vitest's worker ESM loader) the static `import` named-export doesn't resolve,
// so we use createRequire to grab the constructor at runtime. This works in both
// ESM and CJS contexts and keeps the package dependency-free.
const require = createRequire(import.meta.url);
const sqlite = require("node:sqlite") as typeof import("node:sqlite");
const DatabaseSync: typeof import("node:sqlite").DatabaseSync =
  sqlite.DatabaseSync;

import { v7 as uuidv7 } from "uuid";
import type {
  AgentEvent,
  AgentState,
  CheckpointManager,
  RunState,
} from "./index.js";

const DEFAULT_AUTO_CHECKPOINT = 10;

export interface CoreOptions {
  dbPath: string;
  autoCheckpointInterval?: number;
}

interface InternalState {
  runId: string;
  state: RunState;
  step: number;
  startedAt: string;
  endedAt: string | null;
  data: Record<string, unknown>;
  usage: Record<string, number>;
}

function nowIso(): string {
  return new Date().toISOString();
}

export class SqliteCheckpointManager implements CheckpointManager {
  #db: InstanceType<typeof DatabaseSync>;

  constructor(db: InstanceType<typeof DatabaseSync>) {
    this.#db = db;
    this.#db.exec(`
      CREATE TABLE IF NOT EXISTS wave_checkpoints (
        run_id   TEXT NOT NULL,
        seq      INTEGER NOT NULL,
        ts       INTEGER NOT NULL,
        state    TEXT NOT NULL,
        PRIMARY KEY (run_id, seq)
      );
      CREATE INDEX IF NOT EXISTS idx_wave_run ON wave_checkpoints(run_id);
    `);
  }

  create(runId: string, agentState: AgentState): string {
    const seq = this.list(runId).length;
    const stmt = this.#db.prepare(
      "INSERT INTO wave_checkpoints (run_id, seq, ts, state) VALUES (?, ?, ?, ?)",
    );
    const ts = Date.now();
    stmt.run(runId, seq, ts, JSON.stringify(agentState));
    return `${runId}@${seq}`;
  }

  recover(runId: string): AgentState | null {
    const row = this.#db
      .prepare(
        "SELECT state FROM wave_checkpoints WHERE run_id = ? ORDER BY seq DESC LIMIT 1",
      )
      .get(runId) as { state: string } | null | undefined;
    if (row === null || row === undefined) return null;
    return JSON.parse(row.state) as AgentState;
  }

  hasCheckpoint(runId: string): boolean {
    const row = this.#db.prepare(
      "SELECT 1 FROM wave_checkpoints WHERE run_id = ? LIMIT 1",
    ).get(runId);
    return row !== null && row !== undefined;
  }

  list(runId: string): string[] {
    const rows = this.#db
      .prepare(
        "SELECT seq FROM wave_checkpoints WHERE run_id = ? ORDER BY seq ASC",
      )
      .all(runId) as Array<{ seq: number }>;
    return rows.map((r) => `${runId}@${r.seq}`);
  }

  delete(runId: string): void {
    this.#db.prepare("DELETE FROM wave_checkpoints WHERE run_id = ?").run(runId);
  }
}

export class AgentStateMachine {
  readonly runId: string;
  readonly #db: InstanceType<typeof DatabaseSync>;
  readonly #checkpoints: SqliteCheckpointManager;
  readonly #autoCheckpoint: number;
  #internal: InternalState;

  constructor(db: InstanceType<typeof DatabaseSync>, opts?: Partial<CoreOptions>) {
    this.runId = uuidv7();
    this.#db = db;
    const auto = opts?.autoCheckpointInterval ?? DEFAULT_AUTO_CHECKPOINT;
    this.#autoCheckpoint = auto;
    this.#checkpoints = new SqliteCheckpointManager(db);
    this.#internal = {
      runId: this.runId,
      state: "created",
      step: 0,
      startedAt: nowIso(),
      endedAt: null,
      data: {},
      usage: { input: 0, output: 0, cache_read: 0, cache_write: 0 },
    };
    this.#initSchema();
    this.#persist(true);
  }

  get state(): RunState {
    return this.#internal.state;
  }

  get step(): number {
    return this.#internal.step;
  }

  get checkpoints(): CheckpointManager {
    return this.#checkpoints;
  }

  start(): void {
    this.#assertState(["created", "recovered"]);
    this.#internal.state = "running";
    this.#internal.startedAt = nowIso();
    this.#persistAndLog("started", {});
  }

  checkpoint(): string {
    const state = this.getState();
    this.#internal.state = "checkpointed";
    const seq = this.#checkpoints.create(this.runId, state);
    this.#persistAndLog("checkpoint_created", { tag: seq });
    return seq;
  }

  recover(): AgentState | null {
    const recovered = this.#checkpoints.recover(this.runId);
    if (!recovered) {
      this.#persistAndLog("recovery_failed", { reason: "no checkpoint" });
      return null;
    }
    this.#internal.data = recovered.data;
    this.#internal.step = recovered.step;
    this.#internal.usage = recovered.usage;
    this.#internal.state = "recovered";
    this.#internal.startedAt = recovered.startedAt ?? nowIso();
    this.#persistAndLog("recovery_resumed", { fromStep: recovered.step });
    return recovered;
  }

  complete(): void {
    this.#assertState(["running", "recovered"]);
    this.#internal.state = "completed";
    this.#internal.endedAt = nowIso();
    this.#persistAndLog("completed", {});
  }

  fail(reason: string): void {
    this.#internal.state = "failed";
    this.#internal.endedAt = nowIso();
    this.#persistAndLog("failed", { reason });
  }

  recordEvent(event: Omit<AgentEvent, "runId" | "step">): void {
    const full: AgentEvent = {
      runId: this.runId,
      step: this.#internal.step,
      timestamp: Date.now(),
      type: event.type,
      data: event.data,
    };
    const stmt = this.#db.prepare(
      "INSERT INTO agent_log (run_id, step, ts, type, data) VALUES (?, ?, ?, ?, ?)",
    );
    stmt.run(
      full.runId,
      full.step,
      full.timestamp,
      full.type,
      JSON.stringify(full.data),
    );
  }

  getEvents(sinceStep = 0): AgentEvent[] {
    const rows = this.#db
      .prepare(
        "SELECT run_id, step, ts, type, data FROM agent_log WHERE run_id = ? AND step >= ? ORDER BY ts ASC",
      )
      .all(this.runId, sinceStep) as Array<{
      run_id: string;
      step: number;
      ts: number;
      type: string;
      data: string;
    }>;
    return rows.map((r) => ({
      runId: r.run_id,
      step: r.step,
      timestamp: r.ts,
      type: r.type,
      data: JSON.parse(r.data),
    }));
  }

  getState(): AgentState {
    return {
      runId: this.#internal.runId,
      state: this.#internal.state,
      data: { ...this.#internal.data },
      step: this.#internal.step,
      startedAt: this.#internal.startedAt,
      endedAt: this.#internal.endedAt,
      usage: { ...this.#internal.usage },
    };
  }

  /** Advance the step counter; auto-checkpoints every N steps. */
  nextStep(toolInfo?: { input?: number; output?: number; cost?: number }): {
    step: number;
    autoCheckpoint: string | null;
  } {
    this.#internal.step += 1;
    if (toolInfo) {
      if (toolInfo.input) this.#internal.usage.input = (this.#internal.usage.input ?? 0) + toolInfo.input;
      if (toolInfo.output) this.#internal.usage.output = (this.#internal.usage.output ?? 0) + toolInfo.output;
      if (toolInfo.cost) {
        this.#internal.usage.cost = (this.#internal.usage.cost ?? 0) + toolInfo.cost;
      }
    }
    this.#persist(false);
    let auto: string | null = null;
    if (
      this.#internal.step % this.#autoCheckpoint === 0 &&
      this.#internal.state === "running"
    ) {
      auto = this.checkpoint();
    }
    return { step: this.#internal.step, autoCheckpoint: auto };
  }

  setData(data: Record<string, unknown>): void {
    this.#internal.data = data;
    this.#persist(false);
  }

  getDb(): InstanceType<typeof DatabaseSync> {
    return this.#db;
  }

  #initSchema(): void {
    this.#db.exec(`
      CREATE TABLE IF NOT EXISTS agent_runs (
        run_id      TEXT PRIMARY KEY,
        state       TEXT NOT NULL,
        step        INTEGER NOT NULL DEFAULT 0,
        started_at  TEXT NOT NULL,
        ended_at    TEXT,
        data        TEXT NOT NULL,
        usage       TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS agent_log (
        id        INTEGER PRIMARY KEY AUTOINCREMENT,
        run_id    TEXT NOT NULL,
        step      INTEGER NOT NULL,
        ts        INTEGER NOT NULL,
        type      TEXT NOT NULL,
        data      TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_log_run ON agent_log(run_id);
      CREATE INDEX IF NOT EXISTS idx_log_step ON agent_log(run_id, step);
    `);
  }

  #persist(upsertRun: boolean): void {
    if (upsertRun) {
      const stmt = this.#db.prepare(
        "INSERT OR REPLACE INTO agent_runs (run_id, state, step, started_at, ended_at, data, usage) VALUES (?, ?, ?, ?, ?, ?, ?)",
      );
      stmt.run(
        this.#internal.runId,
        this.#internal.state,
        this.#internal.step,
        this.#internal.startedAt,
        this.#internal.endedAt,
        JSON.stringify(this.#internal.data),
        JSON.stringify(this.#internal.usage),
      );
    } else {
      const stmt = this.#db.prepare(
        "UPDATE agent_runs SET state = ?, step = ?, started_at = ?, ended_at = ?, data = ?, usage = ? WHERE run_id = ?",
      );
      stmt.run(
        this.#internal.state,
        this.#internal.step,
        this.#internal.startedAt,
        this.#internal.endedAt,
        JSON.stringify(this.#internal.data),
        JSON.stringify(this.#internal.usage),
        this.#internal.runId,
      );
    }
  }

  #persistAndLog(type: string, data: Record<string, unknown>): void {
    this.recordEvent({ type, data, timestamp: Date.now() });
    this.#persist(false);
  }

  #assertState(allowed: RunState[]): void {
    if (!allowed.includes(this.#internal.state)) {
      throw new Error(
        `Invalid transition from ${this.#internal.state} (allowed: ${allowed.join(", ")})`,
      );
    }
  }
}

export function openDb(dbPath: string): InstanceType<typeof DatabaseSync> {
  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA journal_mode = WAL;");
  return db;
}