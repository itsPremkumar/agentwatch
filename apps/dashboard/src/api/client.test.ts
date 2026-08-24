import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const BASE = "http://test.api";

async function loadClient() {
  const mod = await import("./client.js");
  return mod;
}

function mockFetch(body: unknown, status = 200) {
  return vi.fn().mockResolvedValue({
    ok: status < 400,
    status,
    text: () => Promise.resolve(JSON.stringify(body)),
    json: () => Promise.resolve(body),
  } as unknown as Response);
}

describe("api client", () => {
  const origFetch = global.fetch;
  const origEnv = process.env;

  afterEach(() => {
    vi.restoreAllMocks();
    global.fetch = origFetch;
    process.env = origEnv;
  });

  it("listRuns calls /api/runs", async () => {
    const fetchMock = mockFetch({ data: [{ runId: "r1", state: "running", step: 5, startedAt: "x", endedAt: null, usage: { input: 1, output: 1, cost: 0.01 } }] });
    vi.stubGlobal("fetch", fetchMock);
    const { client } = await loadClient();
    const runs = await client.listRuns();
    expect(runs).toHaveLength(1);
    expect(runs[0]!.runId).toBe("r1");
  });

  it("getRun calls /api/runs/:id", async () => {
    vi.stubGlobal("fetch", mockFetch({ data: { runId: "abc", state: "running", step: 1, startedAt: "x", endedAt: null, usage: { input: 0, output: 0 } } }));
    const { client } = await loadClient();
    const run = await client.getRun("abc");
    expect(run.runId).toBe("abc");
  });

  it("getRunLogs with query params", async () => {
    const fetchMock = mockFetch({ data: [] });
    vi.stubGlobal("fetch", fetchMock);
    const { client } = await loadClient();
    await client.getRunLogs("abc", { sinceStep: 5, limit: 10 });
    expect(fetchMock.mock.calls[0]![0]).toContain("sinceStep=5");
    expect(fetchMock.mock.calls[0]![0]).toContain("limit=10");
  });

  it("getCheckpoints calls /api/runs/:id/checkpoints", async () => {
    vi.stubGlobal("fetch", mockFetch({ data: [{ tag: "r1@0", step: 10, ts: 123, state: "{}" }] }));
    const { client } = await loadClient();
    const pts = await client.getCheckpoints("r1");
    expect(pts[0]!.tag).toBe("r1@0");
  });

  it("throws ApiError on non-ok response", async () => {
    vi.stubGlobal("fetch", mockFetch({ error: "server" }, 500));
    const { client, ApiError } = await loadClient();
    await expect(client.listRuns()).rejects.toThrow(ApiError);
  });

  it("getAlerts with no runId omits query", async () => {
    const fetchMock = mockFetch({ data: [] });
    vi.stubGlobal("fetch", fetchMock);
    const { client } = await loadClient();
    await client.getAlerts();
    expect(fetchMock.mock.calls[0]![0]).toContain("/api/alerts");
  });

  it("getAlerts with runId adds query", async () => {
    const fetchMock = mockFetch({ data: [] });
    vi.stubGlobal("fetch", fetchMock);
    const { client } = await loadClient();
    await client.getAlerts("r1");
    expect(fetchMock.mock.calls[0]![0]).toContain("runId=r1");
  });

  it("acknowledgeAlert POSTs", async () => {
    const fetchMock = mockFetch({});
    vi.stubGlobal("fetch", fetchMock);
    const { client } = await loadClient();
    await client.acknowledgeAlert("alert1");
    expect(fetchMock.mock.calls[0]![1]?.method).toBe("POST");
    expect(fetchMock.mock.calls[0]![0]).toContain("/alerts/alert1/ack");
  });
});
