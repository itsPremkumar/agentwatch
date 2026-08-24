import { describe, it, expect } from "vitest";
import {
  createStreamReducer,
  timelineReducer,
} from "./stream-reducer.js";

describe("createStreamReducer", () => {
  const reducer = createStreamReducer<{ n: number }>();
  const initial = {
    status: "idle" as const,
    data: [] as { n: number }[],
    error: null,
    lastEvent: null as unknown as MessageEvent,
  };

  it("open → status open", () => {
    const next = reducer(initial, { type: "open" });
    expect(next.status).toBe("open");
    expect(next.error).toBe(null);
  });

  it("event appends payload", () => {
    const next = reducer(initial, { type: "event", payload: { n: 1 } });
    expect(next.data).toHaveLength(1);
    expect(next.data[0]!).toEqual({ n: 1 });
  });

  it("error → status error + error set", () => {
    const err = new Error("boom");
    const next = reducer(initial, { type: "error", error: err });
    expect(next.status).toBe("error");
    expect(next.error).toBe(err);
  });

  it("close → status closed", () => {
    const next = reducer(initial, { type: "close" });
    expect(next.status).toBe("closed");
  });

  it("reset → clears data + idle", () => {
    const withData = reducer(initial, { type: "event", payload: { n: 1 } });
    const reset = reducer(withData, { type: "reset" });
    expect(reset.data).toHaveLength(0);
    expect(reset.status).toBe("idle");
  });

  it("default returns same state for unknown action", () => {
    const next = reducer(initial, { type: "noop" as any });
    expect(next).toBe(initial);
  });
});

describe("timelineReducer", () => {
  const initial: Array<{ step: number; type: string; ts: number; data: Record<string, unknown> }> = [];

  it("append adds an entry", () => {
    const next = timelineReducer(initial, {
      type: "append",
      entry: { step: 1, type: "ToolCall", ts: 100, data: {} },
    });
    expect(next).toHaveLength(1);
    expect(next[0]!.step).toBe(1);
  });

  it("append appends multiple in order", () => {
    let state = timelineReducer(initial, {
      type: "append",
      entry: { step: 1, type: "a", ts: 1, data: {} },
    });
    state = timelineReducer(state, {
      type: "append",
      entry: { step: 2, type: "b", ts: 2, data: {} },
    });
    expect(state).toHaveLength(2);
    expect(state[0]!.type).toBe("a");
    expect(state[1]!.type).toBe("b");
  });

  it("clear empties the array", () => {
    const withEntries = [
      { step: 1, type: "a", ts: 1, data: {} },
    ];
    const next = timelineReducer(withEntries, { type: "clear" });
    expect(next).toHaveLength(0);
  });

  it("default returns same reference for unknown action", () => {
    const next = timelineReducer(initial, { type: "noop" as any });
    expect(next).toBe(initial);
  });
});

describe("useTimeline", () => {
  it("timelineReducer is the reducer used by useTimeline", () => {
    // useTimeline returns useReducer(timelineReducer, []);
    // we verify the reducer directly is the timelineReducer.
    expect(typeof timelineReducer).toBe("function");
    const next = timelineReducer([], {
      type: "append",
      entry: { step: 1, type: "t", ts: 1, data: {} },
    });
    expect(next).toHaveLength(1);
    expect(next[0]!.step).toBe(1);
  });
});
