/**
 * RunViewer page — live run detail: streaming logs (SSE) + trace graph +
 * checkpoint timeline. Reuses the TrackForge useSSE + stream-reducer pattern.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { Badge, Button, Card, StatusIndicator } from "../components/ui/index.js";
import { useRunDetail, useCheckpoints } from "../hooks/useAgentWatch.js";
import { timelineReducer, useTimeline, type TimelineAction, type TimelineEntry } from "../lib/stream-reducer.js";
import { client, type LogEvent, type Alert } from "../api/client.js";

type TraceNode = { id: string; label: string; type: string };
type TraceEdge = { from: string; to: string };

function traceFromLogs(logs: LogEvent[]): { nodes: TraceNode[]; edges: TraceEdge[] } {
  const nodes: TraceNode[] = [];
  const edges: TraceEdge[] = [];
  logs.forEach((log, i) => {
    const id = log.type + "@" + log.step;
    nodes.push({ id, label: log.type, type: log.type });
    if (i > 0) {
      const prev = logs[i - 1]!;
      edges.push({ from: prev.type + "@" + prev.step, to: id });
    }
  });
  return { nodes, edges };
}

export function RunViewer() {
  const { runId } = useParams<{ runId: string }>();
  const { run, loading, error } = useRunDetail(runId ?? null);
  const [entries, dispatch] = useTimeline();

  // Load history
  const [historyLoaded, setHistoryLoaded] = useState(false);
  useEffect(() => {
    if (!runId || historyLoaded) return;
    const controller = new AbortController();
    void (async () => {
      try {
        if (controller.signal.aborted) return;
        const logs = await client.getRunLogs(runId, { limit: 500 });
        if (controller.signal.aborted) return;
        dispatch({ type: "clear" });
        for (const l of logs) {
          dispatch({
            type: "append",
            entry: {
              step: l.step,
              type: l.type,
              ts: l.timestamp,
              data: l.data,
            },
          });
        }
      } catch {
        /* ignore history load errors, SSE will catch up */
      } finally {
        if (!controller.signal.aborted) setHistoryLoaded(true);
      }
    })();
    return () => controller.abort();
  }, [runId, historyLoaded, dispatch]);

  // Live SSE stream
  useEffect(() => {
    if (!runId) return;
    const controller = new AbortController();
    void (async () => {
      const { streamRunEvents } = await import("../api/client.js");
      if (controller.signal.aborted) return;
      const { close } = streamRunEvents(runId, (evt) => {
        if (controller.signal.aborted) return;
        if (evt.type === "message" && evt.data && typeof evt.data === "object") {
          const d = evt.data as { type?: string; step?: number; ts?: number; data?: Record<string, unknown> };
          if (d.type) {
            dispatch({
              type: "append",
              entry: {
                step: d.step ?? 0,
                type: d.type,
                ts: d.ts ?? Date.now(),
                data: d.data ?? {},
              },
            });
          }
        }
      });
      if (!controller.signal.aborted) {
        // keep close for teardown
        void close;
      }
      controller.signal.addEventListener("abort", () => close());
    })();
    return () => controller.abort();
  }, [runId, dispatch]);

  const trace = useMemo(() => traceFromLogs(
    entries.map((e) => ({ step: e.step, type: e.type, timestamp: e.ts, data: e.data } as LogEvent))
  ), [entries]);

  const { points, loading: cpLoading } = useCheckpoints(runId ?? null);

  if (loading) return <p className="p-4">Loading run…</p>;
  if (error) return <p className="p-4 text-red-600">Error: {error.message}</p>;

  return (
    <div className="p-4">
      <header className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Run {runId?.slice(0, 12)}…</h1>
          {run && (
            <StatusIndicator
              status={run.state === "running" ? "running" : run.state === "completed" ? "success" : run.state === "failed" ? "error" : "idle"}
              label={run.state}
            />
          )}
        </div>
        <div className="text-sm text-slate-600">
          Steps: {run?.step ?? entries.length} · Cost: ${run?.usage?.cost?.toFixed?.(4) ?? "0.0000"}
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card header="Log Stream">
          <div className="h-80 overflow-y-auto font-mono text-xs">
            {entries.length === 0 ? (
              <p className="text-slate-400">Waiting for events…</p>
            ) : (
              <ul className="space-y-1">
                {entries.map((e, i) => (
                  <li key={i} className="border-l-2 border-blue-200 pl-2">
                    <span className="text-slate-500">[{e.step}]</span>{" "}
                    <Badge variant="outline">{e.type}</Badge>{" "}
                    <span className="text-slate-600">{JSON.stringify(e.data)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>

        <Card header="Trace Graph">
          <div className="h-80 overflow-auto">
            {trace.nodes.length === 0 ? (
              <p className="text-slate-400">No trace nodes yet.</p>
            ) : (
              <div className="flex flex-col gap-1">
                {trace.nodes.map((n) => (
                  <div key={n.id} className="flex items-center gap-2">
                    <Badge variant="secondary">{n.type}</Badge>
                    <span className="text-xs">{n.label}</span>
                  </div>
                ))}
                {trace.edges.map((e, i) => (
                  <div key={i} className="ml-4 text-xs text-slate-400">
                    {e.from} → {e.to}
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>

      <CheckpointTimeline checkpoints={points} loading={cpLoading} runId={runId ?? ""} />
    </div>
  );
}

function CheckpointTimeline({
  checkpoints,
  loading,
  runId,
}: {
  checkpoints: ReturnType<typeof useCheckpoints>["points"];
  loading: boolean;
  runId: string;
}) {
  const { recover } = useRecoverRun(runId);
  if (loading) return <p className="mt-4 text-sm text-slate-500">Loading checkpoints…</p>;
  if (checkpoints.length === 0) return null;
  return (
    <Card header="Checkpoint Timeline" className="mt-4">
      <ul className="space-y-2">
        {checkpoints.map((cp) => (
          <li key={cp.tag} className="flex items-center justify-between">
            <div>
              <Badge>{cp.tag}</Badge>
              <span className="ml-2 text-sm text-slate-600">step {cp.step} @ {new Date(cp.ts).toLocaleTimeString()}</span>
            </div>
            <Button size="sm" variant="outline" onClick={() => recover(cp.tag)}>Recover</Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Hook to invoke recover via API. */
function useRecoverRun(runId: string) {
  const [recovering, setRecovering] = useState(false);
  const recover = async (tag: string) => {
    setRecovering(true);
    try {
      await fetch(`${import.meta.env?.AGENTWATCH_API_BASE ?? "http://localhost:4000"}/api/runs/${runId}/recover`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ checkpoint: tag }),
      });
    } catch {
      /* ignore */
    } finally {
      setRecovering(false);
    }
  };
  return { recover, recovering };
}
