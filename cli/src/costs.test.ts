import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { CostStore } from "../src/costs.js";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rmSync } from "node:fs";

let dbPath: string;
let store: CostStore;

beforeEach(() => {
  dbPath = join(tmpdir(), `aw-cost-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`);
  store = new CostStore(dbPath);
});

afterEach(() => {
  store.close();
  try { rmSync(dbPath, { force: true }); } catch {}
});

describe("CostStore", () => {
  it("records and retrieves costs", () => {
    store.record({ runId: "r1", step: 1, model: "gpt-4", tokens: { input: 1000, output: 500 }, cost: 0.015, ts: 1000 });
    const costs = store.getRunCosts("r1");
    expect(costs).toHaveLength(1);
    expect(costs[0]!.cost).toBe(0.015);
    expect(costs[0]!.model).toBe("gpt-4");
  });

  it("getRunTotal sums costs", () => {
    store.record({ runId: "r1", step: 1, model: "m", tokens: { input: 1, output: 1 }, cost: 0.1, ts: 1 });
    store.record({ runId: "r1", step: 2, model: "m", tokens: { input: 1, output: 1 }, cost: 0.2, ts: 2 });
    expect(store.getRunTotal("r1")).toBeCloseTo(0.3);
  });

  it("totalSpent sums all runs", () => {
    store.record({ runId: "r1", step: 1, model: "m", tokens: { input: 1, output: 1 }, cost: 0.1, ts: 1 });
    store.record({ runId: "r2", step: 1, model: "m", tokens: { input: 1, output: 1 }, cost: 0.4, ts: 2 });
    expect(store.totalSpent).toBeCloseTo(0.5);
  });

  it("getAllRuns aggregates by run", () => {
    store.record({ runId: "r1", step: 1, model: "m", tokens: { input: 1, output: 1 }, cost: 0.1, ts: 1 });
    store.record({ runId: "r1", step: 2, model: "m", tokens: { input: 1, output: 1 }, cost: 0.2, ts: 2 });
    store.record({ runId: "r2", step: 1, model: "m", tokens: { input: 1, output: 1 }, cost: 0.5, ts: 3 });
    const runs = store.getAllRuns();
    expect(runs).toHaveLength(2);
    const r1 = runs.find((r) => r.runId === "r1")!;
    expect(r1.total).toBeCloseTo(0.3);
    expect(r1.entries).toBe(2);
  });

  it("recordFromTokens computes + records cost", () => {
    const cost = store.recordFromTokens(
      "r1",
      1,
      "gpt-4o",
      { input: 1_000_000, output: 1_000_000 },
      { input: 0.01, output: 0.03 },
    );
    // 1M*0.01/1M + 1M*0.03/1M = 0.01 + 0.03 = 0.04
    expect(cost).toBeCloseTo(0.04);
    expect(store.getRunTotal("r1")).toBeCloseTo(0.04);
  });

  it("computeCost handles cache tokens", () => {
    const cost = store.computeCost(
      { input: 0, output: 0, cacheRead: 1_000_000, cacheWrite: 0 },
      { input: 0, output: 0, cacheRead: 0.002 },
    );
    expect(cost).toBeCloseTo(0.002);
  });

  it("returns empty for unknown run", () => {
    expect(store.getRunCosts("nope")).toHaveLength(0);
    expect(store.getRunTotal("nope")).toBe(0);
  });

  it("getAllRuns returns empty when no data", () => {
    expect(store.getAllRuns()).toHaveLength(0);
  });
});
