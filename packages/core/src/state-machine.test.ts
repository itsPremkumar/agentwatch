import { describe, it, expect, beforeEach, afterEach, rmSync } from "vitest";
import { rmSync as nodeRmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { openDb, AgentStateMachine, SqliteCheckpointManager } from "../src/state-machine.js";
import type { DatabaseSync } from "node:sqlite";
import { CircuitBreakerSet } from "@agentwatch/circuit-breaker";

describe("AgentStateMachine", () => {
  let dbPath: string;
  let db: DatabaseSync;

  beforeEach(() => {
    dbPath = join(tmpdir(), `aw-core-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`);
    db = openDb(dbPath);
  });

  afterEach(() => {
    db.close();
    try {
      nodeRmSync(dbPath, { force: true });
    } catch {}
  });

  it("starts in created state with a uuidv7 runId", () => {
    const sm = new AgentStateMachine(db);
    expect(sm.state).toBe("created");
    expect(sm.step).toBe(0);
    expect(sm.runId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it("transitions created -> running -> completed", () => {
    const sm = new AgentStateMachine(db);
    sm.start();
    expect(sm.state).toBe("running");
    sm.complete();
    expect(sm.state).toBe("completed");
    expect(sm.getState().endedAt).not.toBe(null);
  });

  it("fails with reason", () => {
    const sm = new AgentStateMachine(db);
    sm.start();
    sm.fail("boom");
    expect(sm.state).toBe("failed");
    const events = sm.getEvents();
    const failed = events.find((e) => e.type === "failed");
    expect(failed).toBeDefined();
    expect(failed!.data.reason).toBe("boom");
  });

  it("rejects invalid transition (running -> created)", () => {
    const sm = new AgentStateMachine(db);
    sm.start();
    expect(() => sm.start()).toThrow(/Invalid transition/);
  });

  it("records + retrieves events", () => {
    const sm = new AgentStateMachine(db);
    sm.start();
    sm.recordEvent({ type: "AgentStepEvent", data: { step: 1 } });
    sm.recordEvent({ type: "ToolCallCompletedEvent", data: { name: "grep" } });
    const events = sm.getEvents();
    expect(events).toHaveLength(3);
    expect(events[1]!.type).toBe("AgentStepEvent");
  });

  it("auto-checkpoints every N steps (default 10)", () => {
    const sm = new AgentStateMachine(db);
    sm.start();
    let tag: string | null = null;
    for (let i = 1; i <= 10; i++) {
      const r = sm.nextStep();
      if (r.autoCheckpoint) tag = r.autoCheckpoint;
    }
    expect(sm.step).toBe(10);
    expect(tag).toBeTruthy();
    expect(sm.checkpoints.hasCheckpoint(sm.runId)).toBe(true);
  });

  it("checkpoint + recover round-trips state", () => {
    const sm = new AgentStateMachine(db, { autoCheckpointInterval: 1000 });
    sm.start();
    sm.setData({ messages: ["hello"], score: 42 });
    sm.nextStep();
    sm.nextStep();
    const tag = sm.checkpoint();
    expect(tag).toBeTruthy();

    // Build a second machine sharing the same db, then "recover" using the
    // checkpoint manager directly (the runId is the link key).
    const sm2 = new AgentStateMachine(db, { autoCheckpointInterval: 1000 });
    const recovered = sm.checkpoints.recover(sm.runId);
    expect(recovered).not.toBe(null);
    expect(recovered!.step).toBe(2);
    expect(recovered!.data.messages).toEqual(["hello"]);
    expect(recovered!.data.score).toBe(42);
  });

  it("recover() on machine returns null when no checkpoint", () => {
    const sm = new AgentStateMachine(db);
    sm.start();
    const r = sm.recover();
    expect(r).toBeNull();
    const events = sm.getEvents();
    expect(events.some((e) => e.type === "recovery_failed")).toBe(true);
  });
});

describe("SqliteCheckpointManager", () => {
  let dbPath: string;
  let db: DatabaseSync;

  beforeEach(() => {
    dbPath = join(tmpdir(), `aw-cp-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`);
    db = openDb(dbPath);
  });

  afterEach(() => {
    db.close();
    try {
      nodeRmSync(dbPath, { force: true });
    } catch {}
  });

  it("create / recover / hasCheckpoint / list / delete", () => {
    const mgr = new SqliteCheckpointManager(db);
    expect(mgr.hasCheckpoint("r1")).toBe(false);

    const state1 = { runId: "r1", state: "running", data: { a: 1 }, step: 1, startedAt: "x", endedAt: null, usage: {} } as any;
    const state2 = { runId: "r1", state: "running", data: { a: 2 }, step: 2, startedAt: "x", endedAt: null, usage: {} } as any;

    mgr.create("r1", state1);
    mgr.create("r1", state2);

    expect(mgr.hasCheckpoint("r1")).toBe(true);
    expect(mgr.list("r1")).toEqual(["r1@0", "r1@1"]);
    const recovered = mgr.recover("r1");
    expect(recovered).toEqual(state2);
    mgr.delete("r1");
    expect(mgr.hasCheckpoint("r1")).toBe(false);
  });
});

describe("integration: circuit-breaker + state machine", () => {
  let dbPath: string;
  let db: DatabaseSync;

  beforeEach(() => {
    dbPath = join(tmpdir(), `aw-int-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`);
    db = openDb(dbPath);
  });

  afterEach(() => {
    db.close();
    try {
      nodeRmSync(dbPath, { force: true });
    } catch {}
  });

  it("circuit breaker trips when state machine steps overrun a tool loop", () => {
    const sm = new AgentStateMachine(db, { autoCheckpointInterval: 1000 });
    sm.start();

    const breakers = new CircuitBreakerSet({ runId: sm.runId, maxSteps: 5 });
    let tripped = false;
    for (let i = 1; i <= 3; i++) {
      const res = breakers.recordToolCall({ name: "search", step: i });
      if (res.tripped) tripped = true;
      sm.nextStep();
    }
    expect(tripped).toBe(true);
    expect(sm.step).toBe(3);
  });

  it("state machine records events that breakers can read back", () => {
    const sm = new AgentStateMachine(db, { autoCheckpointInterval: 1000 });
    sm.start();
    sm.recordEvent({ type: "ToolCallStartedEvent", data: { name: "grep" } });
    sm.recordEvent({ type: "ToolCallCompletedEvent", data: { name: "grep", cost: 0.01 } });
    const events = sm.getEvents();
    expect(events).toContainEqual(
      expect.objectContaining({ type: "ToolCallStartedEvent" }),
    );
    expect(events).toContainEqual(
      expect.objectContaining({ type: "ToolCallCompletedEvent" }),
    );
  });
});
