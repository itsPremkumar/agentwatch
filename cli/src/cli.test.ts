import { describe, it, expect, vi, afterEach } from "vitest";

// Test the CLI commands (cost, runs, recover) at the function level.
// We mock the heavy deps (spawn, core DB) where needed.

describe("CLI command layer", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    process.env.AGENTWATCH_HOME = undefined;
  });

  describe("costCommand", () => {
    it("prints per-run report", async () => {
      // Use a temp db
      const { tmpdir } = await import("node:os");
      const { join } = await import("node:path");
      const { mkdirSync, rmSync } = await import("node:fs");
      const home = tmpdir();
      process.env.AGENTWATCH_HOME = join(home, "aw-test-" + Date.now());

      const { CostStore, resolveDbPath } = await import("./costs.js");
      const dbPath = resolveDbPath();
      const store = new CostStore(dbPath);
      store.record({ runId: "abc1234567", step: 1, model: "gpt-4o", tokens: { input: 1000, output: 500 }, cost: 0.05, ts: 1000 });
      store.record({ runId: "abc1234567", step: 2, model: "gpt-4o", tokens: { input: 2000, output: 1000 }, cost: 0.10, ts: 2000 });
      store.close();

      const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
      const { costCommand } = await import("./cli.js");
      await costCommand({ all: false, run: "abc1234567" });
      expect(log.mock.calls.some((c) => String(c[0]).includes("cost report"))).toBe(true);
      expect(log.mock.calls.some((c) => String(c[0]).includes("0.1500"))).toBe(true);
      log.mockRestore();
      rmSync(process.env.AGENTWATCH_HOME!, { recursive: true, force: true });
    });

    it("prints all-runs report", async () => {
      const { tmpdir } = await import("node:os");
      const { join } = await import("node:path");
      const { rmSync } = await import("node:fs");
      process.env.AGENTWATCH_HOME = join(tmpdir(), "aw-test-all-" + Date.now());

      const { CostStore, resolveDbPath } = await import("./costs.js");
      const store = new CostStore(resolveDbPath());
      store.record({ runId: "r1", step: 1, model: "m", tokens: { input: 1, output: 1 }, cost: 0.2, ts: 1 });
      store.record({ runId: "r2", step: 1, model: "m", tokens: { input: 1, output: 1 }, cost: 0.3, ts: 2 });
      store.close();

      const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
      const { costCommand } = await import("./cli.js");
      await costCommand({ all: true, run: undefined });
      expect(log.mock.calls.some((c) => String(c[0]).includes("all runs"))).toBe(true);
      expect(log.mock.calls.some((c) => String(c[0]).includes("0.5000"))).toBe(true);
      log.mockRestore();
      rmSync(process.env.AGENTWATCH_HOME!, { recursive: true, force: true });
    });

    it("handles empty cost store gracefully", async () => {
      const { tmpdir } = await import("node:os");
      const { join } = await import("node:path");
      const { rmSync } = await import("node:fs");
      process.env.AGENTWATCH_HOME = join(tmpdir(), "aw-test-empty-" + Date.now());

      const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
      const { costCommand } = await import("./cli.js");
      await costCommand({ all: true, run: undefined });
      expect(log.mock.calls.some((c) => String(c[0]).includes("0 runs"))).toBe(true);
      log.mockRestore();
      rmSync(process.env.AGENTWATCH_HOME!, { recursive: true, force: true });
    });
  });

  describe("runsCommand", () => {
    it("lists no runs when empty", async () => {
      const { tmpdir } = await import("node:os");
      const { join } = await import("node:path");
      const { rmSync } = await import("node:fs");
      process.env.AGENTWATCH_HOME = join(tmpdir(), "aw-test-runs-" + Date.now());
      const { CostStore, resolveDbPath } = await import("./costs.js");
      // CostStore creates the file; for listRecoverable we need checkpoints
      // but with no core db it returns empty. Just verify no crash.
      const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
      const { runsCommand } = await import("./cli.js");
      await runsCommand();
      expect(log.mock.calls.some((c) => String(c[0]).includes("recoverable runs"))).toBe(true);
      log.mockRestore();
      rmSync(process.env.AGENTWATCH_HOME!, { recursive: true, force: true });
    });
  });

  describe("recoverCommand error path", () => {
    it("exits with error on missing run", async () => {
      const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
      const exit = vi.spyOn(process, "exit").mockImplementation((code?: number) => {
        throw new Error(`exit:${code}`);
      });
      const { recoverCommand } = await import("./cli.js");
      // process.exit mock throws to simulate exit; we expect console.error first
      await expect(recoverCommand("nonexistent-run", {})).rejects.toThrow(/exit:1/);
      expect(log).toHaveBeenCalled();
      expect(exit).toHaveBeenCalledWith(1);
      log.mockRestore();
      exit.mockRestore();
    });
  });
});

describe("VERSION", () => {
  it("is a semver string", async () => {
    const { VERSION } = await import("./version.js");
    expect(VERSION).toMatch(/^\d+\.\d+\.\d+/);
  });
});
