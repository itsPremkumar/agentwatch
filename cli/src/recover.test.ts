import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { AgentStateMachine, openDb } from "@agentwatch/core";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rmSync, writeFileSync } from "node:fs";

// We test the recover module against a real checkpoint + the resolveDbPath helper.
let dbPath: string;
let db: ReturnType<typeof openDb>;

beforeEach(() => {
  dbPath = join(tmpdir(), `aw-recover-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`);
  db = openDb(dbPath);
});

afterEach(() => {
  try { db.close(); } catch {}
  try { rmSync(dbPath, { force: true }); } catch {}
});

describe("recoverRun", () => {
  it("recovers a run that has a checkpoint", async () => {
    const { AgentStateMachine } = await import("@agentwatch/core");
    const machine = new AgentStateMachine(db, { autoCheckpointInterval: 1000 });
    machine.start();
    machine.setData({ x: 1 });
    machine.nextStep();
    machine.nextStep();
    const tag = machine.checkpoint();

    // Now recover it
    const { recoverRun } = await import("../src/recover.js");
    const recovered = await recoverRun({ runId: machine.runId, dbPath: dbPath });
    expect(recovered.runId).toBe(machine.runId);
    expect(recovered.checkpoint).toBe(tag);
    expect(recovered.state.step).toBe(2);
    expect(recovered.state.data.x).toBe(1);
  });

  it("throws when no checkpoint exists", async () => {
    const { recoverRun } = await import("../src/recover.js");
    await expect(recoverRun({ runId: "ghost", dbPath: dbPath })).rejects.toThrow(/No checkpoint/);
  });

  it("recovers a specific checkpoint tag", async () => {
    const { AgentStateMachine } = await import("@agentwatch/core");
    const machine = new AgentStateMachine(db, { autoCheckpointInterval: 1000 });
    machine.start();
    machine.setData({ v: "first" });
    machine.nextStep();
    const tag1 = machine.checkpoint(); // r@0
    machine.setData({ v: "second" });
    machine.nextStep();
    const tag2 = machine.checkpoint(); // r@1

    const { recoverRun } = await import("../src/recover.js");
    const recovered = await recoverRun({ runId: machine.runId, checkpoint: tag1, dbPath: dbPath });
    expect(recovered.checkpoint).toBe(tag1);
    expect(recovered.state.data.v).toBe("first");
  });
});

describe("listRecoverable", () => {
  it("returns run ids that have checkpoints", async () => {
    const { AgentStateMachine } = await import("@agentwatch/core");
    const machine = new AgentStateMachine(db, { autoCheckpointInterval: 1000 });
    machine.start();
    machine.checkpoint();

    const { listRecoverable } = await import("../src/recover.js");
    const runs = listRecoverable(dbPath);
    expect(runs).toContain(machine.runId);
  });

  it("returns empty list when no checkpoints", async () => {
    const { listRecoverable } = await import("../src/recover.js");
    const runs = listRecoverable(dbPath);
    expect(runs).toEqual([]);
  });
});

describe("resolveDbPath", () => {
  it("returns explicit path resolved", async () => {
    const { resolveDbPath } = await import("../src/costs.js");
    const p = resolveDbPath("foo");
    expect(p).toContain("foo");
  });

  it("returns default path under AGENTWATCH_HOME or tmp", async () => {
    const { resolveDbPath } = await import("../src/costs.js");
    const origHome = process.env.AGENTWATCH_HOME;
    process.env.AGENTWATCH_HOME = "/tmp/.agentwatch-test";
    const p = resolveDbPath();
    // Platform-aware: path.resolve normalises "/tmp" differently on Windows
    expect(p).toMatch(/cost\.sqlite$/);
    expect(p.replace(/\\/g, "/")).toMatch(/\/tmp\/\.agentwatch-test\/cost\.sqlite$/);
    process.env.AGENTWATCH_HOME = origHome;
  });
});
