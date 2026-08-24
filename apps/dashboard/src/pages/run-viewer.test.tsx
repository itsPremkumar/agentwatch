import { render, screen, cleanup } from "@testing-library/react";
import { describe, it, expect, afterEach, vi } from "vitest";

// Use vi.hoisted so the mock factory can reference these stable instances.
const { mockClient, mockStreamRunEvents } = vi.hoisted(() => ({
  mockClient: {
    getRun: vi.fn(),
    getRunLogs: vi.fn(),
    getCheckpoints: vi.fn(),
  },
  mockStreamRunEvents: vi.fn(() => ({
    close: () => {},
    ready: Promise.resolve({}),
  })),
}));

vi.mock("../api/client.js", () => ({
  client: mockClient,
  streamRunEvents: mockStreamRunEvents,
}));

// Mock useParams to return a controlled runId.
vi.mock("react-router-dom", () => ({
  useParams: () => ({ runId: "abc123" }),
  MemoryRouter: ({ children }: { children: React.ReactNode }) => children,
  Link: ({ children }: { children: React.ReactNode; to: string }) => children,
}));

import { RunViewer } from "./run-viewer.js";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  // Re-establish streamRunEvents default after clearAllMocks
  mockStreamRunEvents.mockImplementation(() => ({
    close: () => {},
    ready: Promise.resolve({}),
  }));
});

async function setupRunDetail() {
  mockClient.getRun.mockResolvedValue({
    runId: "abc123",
    state: "running",
    step: 3,
    startedAt: new Date().toISOString(),
    endedAt: null,
    usage: { input: 100, output: 50, cost: 0.05 },
  });
  mockClient.getRunLogs.mockResolvedValue([
    { runId: "abc123", step: 0, type: "started", ts: 1000, data: {} },
    { runId: "abc123", step: 1, type: "ToolCallCompletedEvent", ts: 1001, data: { name: "grep" } },
    { runId: "abc123", step: 2, type: "AgentStepEvent", ts: 1002, data: {} },
  ]);
  mockClient.getCheckpoints.mockResolvedValue([
    { tag: "abc123@0", step: 0, ts: 1000, state: "{}" },
    { tag: "abc123@2", step: 2, ts: 1002, state: "{}" },
  ]);
}

describe("RunViewer page", () => {
  it("renders run detail after fetch", async () => {
    await setupRunDetail();
    render(<RunViewer />);
    expect(await screen.findByText(/Run abc123/)).toBeTruthy();
  });

  it("renders trace graph from log events", async () => {
    await setupRunDetail();
    render(<RunViewer />);
    await screen.findByText(/Trace Graph/);
    expect(screen.getAllByText("started").length).toBeGreaterThan(0);
    expect(screen.getAllByText("ToolCallCompletedEvent").length).toBeGreaterThan(0);
  });

  it("renders checkpoint timeline with recovery points", async () => {
    await setupRunDetail();
    render(<RunViewer />);
    await screen.findByText(/Checkpoint Timeline/);
    expect(screen.getByText("abc123@0")).toBeTruthy();
    expect(screen.getByText("abc123@2")).toBeTruthy();
  });

  it("renders error state on fetch failure", async () => {
    mockClient.getRun.mockRejectedValue(new Error("network down"));
    render(<RunViewer />);
    expect(await screen.findByText(/network down/)).toBeTruthy();
  });

  it("renders status indicator", async () => {
    await setupRunDetail();
    render(<RunViewer />);
    await screen.findByText(/Run abc123/);
    expect(screen.getByText("running")).toBeTruthy();
  });

  it("renders log stream section", async () => {
    await setupRunDetail();
    render(<RunViewer />);
    await screen.findByText(/Log Stream/);
    expect(screen.getAllByText("ToolCallCompletedEvent").length).toBeGreaterThan(0);
  });

  it("shows waiting message when log stream empty", async () => {
    await setupRunDetail();
    mockClient.getRunLogs.mockResolvedValue([]);
    render(<RunViewer />);
    await screen.findByText(/Waiting for events/);
  });

  it("shows no trace nodes message when trace empty", async () => {
    await setupRunDetail();
    mockClient.getRunLogs.mockResolvedValue([]);
    render(<RunViewer />);
    await screen.findByText(/No trace nodes yet/);
  });
});
