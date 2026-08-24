/**
 * @agentwatch/cli — Recovery module.
 *
 * `taskwatch recover <runId> --checkpoint <tag>` resumes an agent from its
 * last CheckpointManager checkpoint. We rehydrate the AgentState from SQLite
 * and return it so the wrapper loop can continue.
 */
import { openDb, AgentStateMachine } from "@agentwatch/core";
import { resolve } from "node:path";
import { tmpdir } from "node:os";

export interface RecoverOptions {
  runId: string;
  checkpoint?: string;
  dbPath?: string;
}

export interface RecoveredState {
  runId: string;
  state: ReturnType<AgentStateMachine["getState"]>;
  checkpoint: string;
}

/**
 * Recover an agent run from a checkpoint. Re-creates the AgentStateMachine
 * pointed at the run's DB and calls recover().
 */
export async function recoverRun(opts: RecoverOptions): Promise<RecoveredState> {
  const dbPath = opts.dbPath ?? resolve(tmpdir(), `agentwatch-${opts.runId}.sqlite`);
  const db = openDb(dbPath);

  // Ensure schema exists (recover may open a db the state machine created).
  db.exec(`
    CREATE TABLE IF NOT EXISTS wave_checkpoints (
      run_id   TEXT NOT NULL,
      seq      INTEGER NOT NULL,
      ts       INTEGER NOT NULL,
      state    TEXT NOT NULL,
      PRIMARY KEY (run_id, seq)
    );
    CREATE INDEX IF NOT EXISTS idx_wave_run ON wave_checkpoints(run_id);
  `);

  // We need a machine whose runId matches the persisted one. The constructor
  // generates a fresh UUID, so we construct one and patch via the checkpoint
  // manager directly.
  const machine = new AgentStateMachine(db, { autoCheckpointInterval: 1000 });

  // If a specific checkpoint tag was requested, recover that exact seq;
  // otherwise recover the latest.
  let state: string | null = null;
  let tag: string = "";
  if (opts.checkpoint) {
    // parse tag like "<runId>@<seq>"
    const parts = opts.checkpoint.split("@");
    const seq = parts.length === 2 ? Number(parts[1]) : null;
    if (seq !== null) {
      const row = db
        .prepare(
          "SELECT state FROM wave_checkpoints WHERE run_id = ? AND seq = ? LIMIT 1",
        )
        .get(opts.runId, seq) as { state: string } | null | undefined;
      if (row) state = row.state;
    }
    tag = opts.checkpoint;
  } else {
    const recovered = machine.checkpoints.recover(opts.runId);
    state = recovered ? JSON.stringify(recovered) : null;
    const list = machine.checkpoints.list(opts.runId);
    tag = list.length > 0 ? list[list.length - 1] : "";
  }

  if (!state) {
    throw new Error(`No checkpoint found for run ${opts.runId}`);
  }

  const agentState = JSON.parse(state) as ReturnType<AgentStateMachine["getState"]>;
  return { runId: opts.runId, state: agentState, checkpoint: tag };
}

/** List all recoverable runs (from the cost store + checkpoint tables). */
export function listRecoverable(dbPath?: string): string[] {
  const db = openDb(dbPath ?? resolve(tmpdir(), "agentwatch.sqlite"));
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS wave_checkpoints (
        run_id   TEXT NOT NULL,
        seq      INTEGER NOT NULL,
        ts       INTEGER NOT NULL,
        state    TEXT NOT NULL,
        PRIMARY KEY (run_id, seq)
      );
    `);
    const rows = db
      .prepare("SELECT DISTINCT run_id FROM wave_checkpoints ORDER BY ts DESC")
      .all() as Array<{ run_id: string } | null>;
    return rows
      .filter((r): r is { run_id: string } => r !== null)
      .map((r) => r.run_id);
  } finally {
    db.close();
  }
}
