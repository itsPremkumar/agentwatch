/**
 * SSE streaming hook + reducer for the dashboard.
 *
 * Mirrors the TrackForge `useSSE` + `stream-reducer` pattern (commit 902cdec):
 * a React hook that opens an EventSource, dispatches parsed events into a
 * reducer, and exposes the accumulated state + status.
 */
import { useEffect, useReducer, useRef, useState } from "react";

export type StreamStatus = "idle" | "connecting" | "open" | "error" | "closed";

export interface StreamState<T> {
  status: StreamStatus;
  data: T[];
  error: Error | null;
  lastEvent: MessageEvent | null;
}

export type StreamAction<T> =
  | { type: "event"; payload: T }
  | { type: "open" }
  | { type: "error"; error: Error | null }
  | { type: "close" }
  | { type: "reset" };

export function createStreamReducer<T>() {
  return function reducer(state: StreamState<T>, action: StreamAction<T>): StreamState<T> {
    switch (action.type) {
      case "open":
        return { ...state, status: "open", error: null };
      case "event":
        return {
          ...state,
          status: "open",
          data: [...state.data, action.payload],
          lastEvent: null as unknown as MessageEvent,
        };
      case "error":
        return { ...state, status: "error", error: action.error };
      case "close":
        return { ...state, status: "closed" };
      case "reset":
        return { status: "idle", data: [], error: null, lastEvent: null };
      default:
        return state;
    }
  };
}

/**
 * useSSE — opens an EventSource to `url`, accumulates `data:` payloads
 * via `select`, and returns the stream state. Auto-reconnects while mounted.
 */
export function useSSE<T = unknown>(
  url: string | null,
  select: (raw: unknown) => T,
): { status: StreamStatus; data: T[]; error: Error | null } {
  const [state, dispatch] = useReducer(createStreamReducer<T>(), {
    status: "idle",
    data: [],
    error: null,
    lastEvent: null,
  } as StreamState<T>);
  const esRef = useRef<EventSource | null>(null);

  useEffect(() => {
    if (!url) {
      dispatch({ type: "close" });
      return;
    }
    dispatch({ type: "reset" });
    const es = new EventSource(url);
    esRef.current = es;

    es.addEventListener("open", () => dispatch({ type: "open" }));
    es.addEventListener("message", (ev: MessageEvent) => {
      try {
        const parsed = JSON.parse(ev.data);
        dispatch({ type: "event", payload: select(parsed) });
      } catch {
        dispatch({ type: "event", payload: select(ev.data) });
      }
    });
    es.addEventListener("error", () => {
      dispatch({ type: "error", error: new Error("SSE connection error") });
    });

    return () => {
      es.close();
      esRef.current = null;
    };
  }, [url, select]);

  return { status: state.status, data: state.data, error: state.error };
}

/** Reducer for trace / log events into a timeline structure. */
export interface TimelineEntry {
  step: number;
  type: string;
  ts: number;
  data: Record<string, unknown>;
}

export type TimelineAction =
  | { type: "append"; entry: TimelineEntry }
  | { type: "clear" };

export function timelineReducer(
  state: TimelineEntry[],
  action: TimelineAction,
): TimelineEntry[] {
  switch (action.type) {
    case "append":
      return [...state, action.entry];
    case "clear":
      return [];
    default:
      return state;
  }
}

export function useTimeline() {
  return useReducer(timelineReducer, []);
}
