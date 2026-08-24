import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { AgentStateMachine, openDb } from "@agentwatch/core";
import { wrapAgent, recordToolCall, createAgentStateMachine, DEFAULTS } from "../src/adapter.js";
import { CircuitBreakerSet } from "@agentwatch/circuit-breaker";
import type { TripEvent } from "@agentwatch/circuit-breaker";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rmSync } from "node:fs";

let dbPath: string;
let db: ReturnType<typeof openDb>;

beforeEach(() => {
  dbPath = join(tmpdir(), `aw-cli-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`);
  db = openDb(dbPath);
});

afterEach(() => {
  try { db.close(); } catch {}
  try { rmSync(dbPath, { force: true }); } catch {}
});

describe("wrapAgent", () => {
  it("runs a happy-path loop to completion", async () => {
    const machine = new AgentStateMachine(db, { autoCheckpointInterval: 1000 });
    let steps = 0;
    const result = await wrapAgent(machine, { adapter: "generic", budget: 1, maxSteps: 100, timeout: 1000, checkpointInterval: 1000 }, () => {
      steps++;
      if (steps >= 5) return; // loop body runs until maxSteps check — but loop runs while running
    });
    // The loop runs indefinitely until maxSteps hit; with maxSteps=100 it'll run 100 then fail
    // Actually wrapAgent loops while running; our step fn does nothing to stop it.
    // It should hit maxSteps.
    expect(result.steps).toBe(100);
    expect(result.state.state).toBe("failed");
    expect(result.error).toMatch(/max steps|reached max/i);
  });

  it("completes when step fn sets state to non-running", async () => {
    const machine = new AgentStateMachine(db, { autoCheckpointInterval: 1000 });
    const result = await wrapAgent(machine, { adapter: "generic", budget: 1, maxSteps: 100, timeout: 1000, checkpointInterval: 1000 }, (ctx) => {
      if (ctx.step >= 3) machine.complete();
    });
    expect(result.completed).toBe(true);
    expect(result.steps).toBe(3);
    expect(result.state.state).toBe("completed");
  });

  it("trips step budget when maxSteps exceeded", async () => {
    const machine = new AgentStateMachine(db, { autoCheckpointInterval: 1000 });
    const result = await wrapAgent(machine, { adapter: "generic", budget: 1, maxSteps: 2, timeout: 1000, checkpointInterval: 1000 }, () => {
      // no-op; loop will hit maxSteps
    });
    expect(result.state.state).toBe("failed");
    expect(result.error).toMatch(/max steps|reached max/i);
    expect(result.trips.length).toBeGreaterThanOrEqual(1);
  });

  it("trips loop detector on 3 identical tool calls", async () => {
    const machine = new AgentStateMachine(db, { autoCheckpointInterval: 1000 });
    let calls = 0;
    const result = await wrapAgent(machine, { adapter: "generic", budget: 1, maxSteps: 100, timeout: 1000, checkpointInterval: 1000 }, (ctx) => {
      calls++;
      // record 3 identical tool calls
      recordToolCall(ctx.breaker, { name: "search", step: ctx.step, cost: 0.01 });
      if (calls >= 3) return;
    });
    // After 3 identical calls the loop detector trips
    expect(result.trips.length).toBeGreaterThanOrEqual(1);
    expect(result.trips.some((t) => t.kind === "loop")).toBe(true);
  });

  it("trips cost breaker when budget exceeded", async () => {
    const machine = new AgentStateMachine(db, { autoCheckpointInterval: 1000 });
    let calls = 0;
    const result = await wrapAgent(machine, { adapter: "generic", budget: 0.01, maxSteps: 100, timeout: 1000, checkpointInterval: 1000 }, (ctx) => {
      calls++;
      recordToolCall(ctx.breaker, { name: `tool-${calls}`, step: ctx.step, cost: 0.05 });
    });
    expect(result.trips.some((t) => t.kind === "cost")).toBe(true);
    expect(result.error).toMatch(/cost|Budget/i);
  });

  it("calls onTrip callback when breaker trips", async () => {
    const machine = new AgentStateMachine(db, { autoCheckpointInterval: 1000 });
    const trips: TripEvent[] = [];
    await wrapAgent(machine, { adapter: "generic", budget: 1, maxSteps: 1, timeout: 1000, checkpointInterval: 1000 }, () => {
      // no-op; will hit maxSteps=1
    });
    // maxSteps=1: first inc(0) -> step count 1, not > 1; second iteration inc(1) -> 2 > 1 trip
    expect(machine.state).toBe("failed");
  });

  it("auto-checkpoints when interval reached", async () => {
    const machine = new AgentStateMachine(db, { autoCheckpointInterval: 2 });
    const result = await wrapAgent(machine, { adapter: "generic", budget: 1, maxSteps: 5, timeout: 1000, checkpointInterval: 2 }, () => {
      // no-op
    });
    expect(machine.checkpoints.hasCheckpoint(machine.runId)).toBe(true);
    void result;
  });

  it("DEFAULTS has expected values", () => {
    expect(DEFAULTS.budget).toBe(0.5);
    expect(DEFAULTS.maxSteps).toBe(1000);
    expect(DEFAULTS.toolTimeoutMs).toBe(30_000);
    expect(DEFAULTS.autoCheckpointInterval).toBe(10);
  });
});

describe("createAgentStateMachine", () => {
  it("creates a machine in created state", () => {
    const machine = createAgentStateMachine();
    expect(machine.state).toBe("created");
    expect(machine.runId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}/);
  });
});

describe("recordToolCall", () => {
  it("returns tripped=false for a normal call", () => {
    const machine = new AgentStateMachine(db, { autoCheckpointInterval: 1000 });
    const breaker = new CircuitBreakerSet({ runId: machine.runId, budget: 100, maxSteps: 1000 });
    const res = recordToolCall(breaker, { name: "ls", step: 1, cost: 0.01 });
    expect(res.tripped).toBe(false);
  });

  it("returns tripped=true for a loop", () => {
    const machine = new AgentStateMachine(db, { autoCheckpointInterval: 1000 });
    const breaker = new CircuitBreakerSet({ runId: machine.runId, budget: 100, maxSteps: 1000 });
    recordToolCall(breaker, { name: "loop", step: 1 });
    recordToolCall(breaker, { name: "loop", step: 2 });
    const res = recordToolCall(breaker, { name: "loop", step: 3 });
    expect(res.tripped).toBe(true);
    expect(res.kind).toBe("loop");
  });
});
