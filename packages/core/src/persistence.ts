/**
 * @agentwatch/core — SQLite persistence layer (better-sqlite3)
 *
 * Uses `better-sqlite3` (synchronous, native module) for all persistence:
 *   - `todos` table        — pending steps awaiting execution
 *   - `agent_log` table    — event log (JSON blobs, indexed by timestamp + run_id)
 *   - `wave_checkpoints`   — serialized agent state at each checkpoint
 *   - `run_meta`           — per-run sequence counters (for ordering)
 *
 * All methods are synchronous — callers wrap in try/catch if async behavior
 * is needed. The sync model is intentional: writes are tiny, atomic, and
 * fast enough that blocking is not a concern for an agent loop.
 */

import Database from 'better-sqlite3';
import type { AgentEvent, AgentState, Todo } from './types.js';

/** Options for {@link SQLiteStore}. */
export interface StoreOptions {
  /** Path to the SQLite database file. `:memory:` for an in-memory DB. */
  dbPath: string;
  /** Enable WAL mode (default true). In-memory DBs cannot use WAL. */
  wal?: boolean;
}

/** Row shape of `wave_checkpoints` from the DB. */
export interface CheckpointRow {
  id: string;
  run_id: string;
  ts: number;
  agent_state: AgentState;
  snapshot: string;
  step_number: number;
}

/** Row shape of `agent_log` entries. */
export interface LogRow {
  id: number;
  event_id: string;
  run_id: string;
  ts: number;
  type: string;
  state: AgentState;
  payload: string;
  seq: number;
}

/**
 * Low-level synchronous SQLite store.
 *
 * Wraps `better-sqlite3` to provide typed CRUD over the three core tables.
 * All prepared statements are compiled once at `init()` time for performance.
 */
export class SQLiteStore {
  private readonly db: Database.Database;
  readonly dbPath: string;
  private initialized = false;

  constructor(options: StoreOptions) {
    this.dbPath = options.dbPath;
    this.db = new Database(options.dbPath);
    // Enable WAL if requested (in-memory DBs cannot use WAL)
    if (options.wal !== false && options.dbPath !== ':memory:') {
      this.db.pragma('journal_mode = WAL');
      this.db.pragma('synchronous = NORMAL');
    }
    this.db.pragma('foreign_keys = ON');
  }

  /** Create tables + indexes. Safe to call multiple times. */
  init(): void {
    if (this.initialized) return;
    this.initialized = true;

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS todos (
        id          TEXT NOT NULL,
        run_id      TEXT NOT NULL,
        description TEXT NOT NULL,
        enqueued_at TEXT NOT NULL,
        started_at  TEXT,
        completed_at TEXT,
        status      TEXT NOT NULL,
        metadata    TEXT,
        PRIMARY KEY (run_id, id)
      );
      CREATE INDEX IF NOT EXISTS idx_todos_run_id ON todos(run_id);

      CREATE TABLE IF NOT EXISTS agent_log (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        event_id   TEXT NOT NULL,
        run_id     TEXT NOT NULL,
        ts         REAL NOT NULL,
        type       TEXT NOT NULL,
        state      TEXT NOT NULL,
        payload    TEXT NOT NULL,
        seq        INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_agent_log_run_id ON agent_log(run_id);
      CREATE INDEX IF NOT EXISTS idx_agent_log_ts     ON agent_log(ts);
      CREATE INDEX IF NOT EXISTS idx_agent_log_run_ts ON agent_log(run_id, ts);

      CREATE TABLE IF NOT EXISTS wave_checkpoints (
        id          TEXT PRIMARY KEY,
        run_id      TEXT NOT NULL,
        ts          REAL NOT NULL,
        agent_state TEXT NOT NULL,
        snapshot    TEXT NOT NULL,
        step_number INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_wave_run_id  ON wave_checkpoints(run_id);
      CREATE INDEX IF NOT EXISTS idx_wave_run_ts  ON wave_checkpoints(run_id, ts);

      CREATE TABLE IF NOT EXISTS run_meta (
        run_id     TEXT PRIMARY KEY,
        next_seq   INTEGER NOT NULL DEFAULT 0,
        created_at REAL NOT NULL
      );
    `);
  }

  /** Close the database connection. */
  close(): void {
    this.db.close();
  }

  /**
   * Persist an event to `agent_log` and bump the run's sequence counter.
   * Returns the assigned sequence number.
   */
  logEvent(event: AgentEvent): number {
    this.init();

    // Ensure run_meta row exists (idempotent)
    const ensure = this.db.prepare(
      'INSERT OR IGNORE INTO run_meta (run_id, next_seq, created_at) VALUES (?, 0, ?)'
    );
    ensure.run(event.runId, event.timestamp);

    // Read current next_seq
    const current = this.db.prepare(
      'SELECT next_seq FROM run_meta WHERE run_id = ?'
    ).get(event.runId) as { next_seq: number } | undefined;
    const seq = current?.next_seq ?? 0;

    // Insert the event with that seq
    const insert = this.db.prepare(
      'INSERT INTO agent_log (event_id, run_id, ts, type, state, payload, seq) ' +
      'VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    insert.run(
      event.eventId,
      event.runId,
      event.timestamp,
      event.type,
      event.state,
      JSON.stringify(event.payload),
      seq
    );

    // Increment the counter
    const inc = this.db.prepare('UPDATE run_meta SET next_seq = next_seq + 1 WHERE run_id = ?');
    inc.run(event.runId);

    return seq;
  }

  /** Return all events for a run, ordered by sequence (chronological). */
  getEventsForRun(runId: string): LogRow[] {
    this.init();
    return this.db.prepare(
      'SELECT id, event_id AS eventId, run_id AS runId, ts, type, state, payload, seq ' +
      'FROM agent_log WHERE run_id = ? ORDER BY seq ASC, ts ASC'
    ).all(runId) as LogRow[];
  }

  /** Return a paginated slice of events for a run. */
  getEventsForRunPaginated(runId: string, offset = 0, limit = 100): LogRow[] {
    this.init();
    return this.db.prepare(
      'SELECT id, event_id AS eventId, run_id AS runId, ts, type, state, payload, seq ' +
      'FROM agent_log WHERE run_id = ? ORDER BY seq ASC, ts ASC LIMIT ? OFFSET ?'
    ).all(runId, limit, offset) as LogRow[];
  }

  /** Count events for a run. */
  countEventsForRun(runId: string): number {
    this.init();
    const row = this.db.prepare(
      'SELECT COUNT(*) AS n FROM agent_log WHERE run_id = ?'
    ).get(runId) as { n: number };
    return row.n;
  }

  /** Insert or replace a todo. */
  upsertTodo(todo: Todo, runId: string): void {
    this.init();
    const stmt = this.db.prepare(
      'INSERT INTO todos (id, run_id, description, enqueued_at, started_at, ' +
      'completed_at, status, metadata) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ' +
      'ON CONFLICT(run_id, id) DO UPDATE SET description = excluded.description, ' +
      'enqueued_at = excluded.enqueued_at, started_at = excluded.started_at, ' +
      'completed_at = excluded.completed_at, status = excluded.status, ' +
      'metadata = excluded.metadata'
    );
    stmt.run(
      todo.id,
      runId,
      todo.description,
      todo.enqueuedAt,
      todo.startedAt ?? null,
      todo.completedAt ?? null,
      todo.status,
      todo.metadata ? JSON.stringify(todo.metadata) : null
    );
  }

  /** Return all todos for a run, ordered by insertion. */
  getTodosForRun(runId: string): Todo[] {
    this.init();
    const rows = this.db.prepare(
      'SELECT id, run_id AS runId, description, enqueued_at AS enqueuedAt, ' +
      'started_at AS startedAt, completed_at AS completedAt, status, metadata ' +
      'FROM todos WHERE run_id = ? ORDER BY enqueued_at ASC'
    ).all(runId) as Array<{
      id: string;
      runId: string;
      description: string;
      enqueuedAt: string;
      startedAt: string | null;
      completedAt: string | null;
      status: string;
      metadata: string | null;
    }>;

    return rows.map((row): Todo => {
      const base: Todo = {
        id: row.id,
        description: row.description,
        enqueuedAt: row.enqueuedAt,
        status: row.status as Todo['status'],
      };
      if (row.startedAt) base.startedAt = row.startedAt;
      if (row.completedAt) base.completedAt = row.completedAt;
      if (row.metadata) base.metadata = JSON.parse(row.metadata) as Record<string, unknown>;
      return base;
    });
  }

  /** Delete all todos for a run. Returns number of rows deleted. */
  clearTodosForRun(runId: string): number {
    this.init();
    const info = this.db.prepare('DELETE FROM todos WHERE run_id = ?').run(runId);
    return info.changes;
  }

  /** Persist a checkpoint row. */
  insertCheckpoint(row: {
    id: string;
    runId: string;
    ts: number;
    agentState: AgentState;
    snapshot: string;
    stepNumber: number;
  }): void {
    this.init();
    const stmt = this.db.prepare(
      'INSERT INTO wave_checkpoints (id, run_id, ts, agent_state, snapshot, step_number) ' +
      'VALUES (?, ?, ?, ?, ?, ?)'
    );
    stmt.run(row.id, row.runId, row.ts, row.agentState, row.snapshot, row.stepNumber);
  }

  /** Return the most recent checkpoint for a run (by timestamp desc). */
  getLatestCheckpoint(runId: string): CheckpointRow | undefined {
    this.init();
    return this.db.prepare(
      'SELECT id, run_id AS runId, ts, agent_state AS agentState, snapshot, step_number AS stepNumber ' +
      'FROM wave_checkpoints WHERE run_id = ? ORDER BY ts DESC, step_number DESC LIMIT 1'
    ).get(runId) as CheckpointRow | undefined;
  }

  /** Return all checkpoints for a run, ordered oldest to newest. */
  getCheckpointsForRun(runId: string): CheckpointRow[] {
    this.init();
    return this.db.prepare(
      'SELECT id, run_id AS runId, ts, agent_state AS agentState, snapshot, step_number AS stepNumber ' +
      'FROM wave_checkpoints WHERE run_id = ? ORDER BY ts ASC, step_number ASC'
    ).all(runId) as CheckpointRow[];
  }

  /** Delete a checkpoint by id. Returns number of rows deleted. */
  deleteCheckpoint(id: string): number {
    this.init();
    const info = this.db.prepare('DELETE FROM wave_checkpoints WHERE id = ?').run(id);
    return info.changes;
  }

  /** Count total events across all runs. */
  countAllEvents(): number {
    this.init();
    const row = this.db.prepare('SELECT COUNT(*) AS n FROM agent_log').get() as { n: number };
    return row.n;
  }
}

export default SQLiteStore;
