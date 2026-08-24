import { render, screen, waitFor } from "@testing-library/react";
import { describe, it, expect, afterEach, vi } from "vitest";

// Mock the API client
vi.mock("../api/client.js", () => ({
  client: {
    getCheckpoints: vi.fn(),
  },
}));

import { client } from "../api/client.js";
import { CheckpointTimeline } from "./checkpoint-timeline.js";

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("CheckpointTimeline", () => {
  it("renders loading state initially", () => {
    (client.getCheckpoints as any).mockImplementation(() => new Promise(() => {}));
    render(<CheckpointTimeline runId="run-abc123" />);
    expect(screen.getByText(/Loading checkpoints/)).toBeTruthy();
  });

  it("renders empty state when no checkpoints", async () => {
    (client.getCheckpoints as any).mockResolvedValue([]);
    render(<CheckpointTimeline runId="run-abc123" />);
    await waitFor(() => {
      expect(screen.getByText(/No checkpoints yet/)).toBeTruthy();
    });
  });

  it("renders checkpoint list with tags and steps", async () => {
    (client.getCheckpoints as any).mockResolvedValue([
      { tag: "run-abc123@0", step: 0, ts: 1000, state: '{"x":1}' },
      { tag: "run-abc123@5", step: 5, ts: 2000, state: '{"x":2}' },
    ]);
    render(<CheckpointTimeline runId="run-abc123" />);
    await waitFor(() => {
      expect(screen.getByText("run-abc123@0")).toBeTruthy();
    });
    expect(screen.getByText("run-abc123@5")).toBeTruthy();
    const stepElements = screen.getAllByText(/step/i);
    expect(stepElements.length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/Recover/).length).toBeGreaterThanOrEqual(2);
  });

  it("renders recovery header with runId", async () => {
    (client.getCheckpoints as any).mockResolvedValue([]);
    render(<CheckpointTimeline runId="run-abc123" />);
    expect(await screen.findByText(/Recovery points for run-abc123/)).toBeTruthy();
  });
});
