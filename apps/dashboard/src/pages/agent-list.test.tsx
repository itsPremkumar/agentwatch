import { render, screen, waitFor } from "@testing-library/react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";

// Mock the API client — useRuns calls client.listRuns internally, with polling.
vi.mock("../api/client.js", () => ({
  client: {
    listRuns: vi.fn(),
  },
}));

import { client } from "../api/client.js";
import { AgentList } from "./agent-list.js";

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("AgentList page", () => {
  it("renders loading state initially", () => {
    (client.listRuns as any).mockImplementation(() => new Promise(() => {}));
    render(
      <MemoryRouter>
        <AgentList />
      </MemoryRouter>,
    );
    expect(screen.getByText(/loading/i)).toBeTruthy();
  });

  it("renders empty state when no runs", async () => {
    (client.listRuns as any).mockResolvedValue([]);
    render(
      <MemoryRouter>
        <AgentList />
      </MemoryRouter>,
    );
    await waitFor(() => {
      expect(screen.getByText(/No runs yet/)).toBeTruthy();
    });
  });

  it("renders run list with data", async () => {
    (client.listRuns as any).mockResolvedValue([
      {
        runId: "run-12345678",
        state: "running",
        step: 5,
        startedAt: new Date().toISOString(),
        endedAt: null,
        usage: { input: 100, output: 50, cost: 0.05 },
      },
    ]);
    render(
      <MemoryRouter>
        <AgentList />
      </MemoryRouter>,
    );
    await waitFor(() => {
      expect(screen.getByText(/run-1234/)).toBeTruthy();
    });
    expect(screen.getByText(/^5$/)).toBeTruthy();
    expect(screen.getByText(/0\.0500/)).toBeTruthy();
  });

  it("renders error state on fetch failure", async () => {
    (client.listRuns as any).mockRejectedValue(new Error("boom"));
    render(
      <MemoryRouter>
        <AgentList />
      </MemoryRouter>,
    );
    await waitFor(() => {
      expect(screen.getByText(/Error loading runs/)).toBeTruthy();
    });
  });

  it("renders refresh button", async () => {
    (client.listRuns as any).mockResolvedValue([]);
    render(
      <MemoryRouter>
        <AgentList />
      </MemoryRouter>,
    );
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Refresh" })).toBeTruthy();
    });
  });

  it("renders title", async () => {
    (client.listRuns as any).mockResolvedValue([]);
    render(
      <MemoryRouter>
        <AgentList />
      </MemoryRouter>,
    );
    expect(await screen.findByText(/AgentWatch/)).toBeTruthy();
  });
});
