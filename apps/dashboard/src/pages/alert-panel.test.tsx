import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { describe, it, expect, afterEach, vi } from "vitest";

// Mock the API client
vi.mock("../api/client.js", () => ({
  client: {
    getAlerts: vi.fn(),
    acknowledgeAlert: vi.fn(),
  },
}));

import { client } from "../api/client.js";
import { AlertPanel } from "./alert-panel.js";

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("AlertPanel", () => {
  it("renders loading state initially", () => {
    (client.getAlerts as any).mockImplementation(() => new Promise(() => {}));
    render(<AlertPanel />);
    expect(screen.getByText(/Loading alerts/)).toBeTruthy();
  });

  it("renders empty state when no alerts", async () => {
    (client.getAlerts as any).mockResolvedValue([]);
    render(<AlertPanel />);
    await waitFor(() => {
      expect(screen.getByText(/No alerts/)).toBeTruthy();
    });
  });

  it("renders alerts with correct kind", async () => {
    (client.getAlerts as any).mockResolvedValue([
      {
        id: "a1",
        runId: "run-abc123",
        kind: "loop",
        reason: "Loop detected: search repeated 3 times",
        step: 5,
        ts: Date.now(),
        acknowledged: false,
      },
      {
        id: "a2",
        runId: "run-def456",
        kind: "cost",
        reason: "Budget exceeded: $0.60 > $0.50",
        step: 10,
        ts: Date.now(),
        acknowledged: false,
      },
    ]);
    render(<AlertPanel />);
    await waitFor(() => {
      expect(screen.getByText(/loop/)).toBeTruthy();
    });
    expect(screen.getByText(/Budget exceeded/)).toBeTruthy();
    expect(screen.getByText(/\$0\.60 > \$0\.50/)).toBeTruthy();
  });

  it("renders timeout alert", async () => {
    (client.getAlerts as any).mockResolvedValue([
      {
        id: "a3",
        runId: "run-timeout",
        kind: "timeout",
        reason: "Tool slowTool exceeded 30000ms",
        step: 1,
        ts: Date.now(),
        acknowledged: false,
      },
    ]);
    render(<AlertPanel />);
    await waitFor(() => {
      expect(screen.getByText(/slowTool/)).toBeTruthy();
    });
  });

  it("renders error state on fetch failure", async () => {
    (client.getAlerts as any).mockRejectedValue(new Error("server error"));
    render(<AlertPanel />);
    await waitFor(() => {
      expect(screen.getByText(/server error/)).toBeTruthy();
    });
  });

  it("acknowledge button calls acknowledgeAlert", async () => {
    (client.getAlerts as any).mockResolvedValue([
      {
        id: "a1",
        runId: "run-abc123",
        kind: "loop",
        reason: "Loop detected",
        step: 5,
        ts: Date.now(),
        acknowledged: false,
      },
    ]);
    (client.acknowledgeAlert as any).mockResolvedValue(undefined);
    render(<AlertPanel />);
    await waitFor(() => {
      expect(screen.getByText("Ack")).toBeTruthy();
    });
    fireEvent.click(screen.getByText("Ack"));
    await waitFor(() => {
      expect(client.acknowledgeAlert).toHaveBeenCalledWith("a1");
    });
  });

  it("hides acknowledge button for acknowledged alerts", async () => {
    (client.getAlerts as any).mockResolvedValue([
      {
        id: "a1",
        runId: "run-abc123",
        kind: "loop",
        reason: "Loop detected",
        step: 5,
        ts: Date.now(),
        acknowledged: true,
      },
    ]);
    render(<AlertPanel />);
    await waitFor(() => {
      expect(screen.queryByText("Ack")).toBeNull();
    });
  });

  it("renders header", async () => {
    (client.getAlerts as any).mockResolvedValue([]);
    render(<AlertPanel />);
    expect(await screen.findByText(/Alerts/)).toBeTruthy();
  });
});
