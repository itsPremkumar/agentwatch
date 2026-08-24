import { useState, useCallback, useEffect, useRef } from "react";
import { client, type AgentRun, type LogEvent, type CheckpointInfo, type Alert } from "../api/client.js";

/** useRuns — fetch + refresh the agent run list. */
export function useRuns(pollMs = 5000) {
  const [runs, setRuns] = useState<AgentRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const data = await client.listRuns();
      setRuns(data);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e : new Error(String(e)));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    if (pollMs > 0) {
      const id = setInterval(refresh, pollMs);
      return () => clearInterval(id);
    }
    return undefined;
  }, [refresh, pollMs]);

  return { runs, loading, error, refresh };
}

/** useRunDetail — fetch a single run. */
export function useRunDetail(runId: string | null) {
  const [run, setRun] = useState<AgentRun | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (!runId) return;
    setLoading(true);
    client
      .getRun(runId)
      .then((r) => {
        setRun(r);
        setError(null);
      })
      .catch((e) => setError(e instanceof Error ? e : new Error(String(e))))
      .finally(() => setLoading(false));
  }, [runId]);

  return { run, loading, error };
}

/** useCheckpoints — recovery points for a run. */
export function useCheckpoints(runId: string | null) {
  const [points, setPoints] = useState<CheckpointInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (!runId) return;
    setLoading(true);
    client
      .getCheckpoints(runId)
      .then((pts) => {
        setPoints(pts);
        setError(null);
      })
      .catch((e) => setError(e instanceof Error ? e : new Error(String(e))))
      .finally(() => setLoading(false));
  }, [runId]);

  return { points, loading, error };
}

/** useAlerts — alerts, optionally filtered to a run. */
export function useAlerts(runId?: string) {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const data = await client.getAlerts(runId);
      setAlerts(data);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e : new Error(String(e)));
    } finally {
      setLoading(false);
    }
  }, [runId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const acknowledge = useCallback(
    async (id: string) => {
      await client.acknowledgeAlert(id);
      setAlerts((prev) =>
        prev.map((a) => (a.id === id ? { ...a, acknowledged: true } : a)),
      );
    },
    [],
  );

  return { alerts, loading, error, refresh, acknowledge };
}

/** useRunLogs — paginated logs for a run. */
export function useRunLogs(runId: string | null, opts?: { sinceStep?: number; limit?: number }) {
  const [logs, setLogs] = useState<LogEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const fetchedRef = useRef(false);

  useEffect(() => {
    if (!runId || fetchedRef.current) return;
    fetchedRef.current = true;
    setLoading(true);
    client
      .getRunLogs(runId, opts)
      .then((l) => {
        setLogs(l);
        setError(null);
      })
      .catch((e) => setError(e instanceof Error ? e : new Error(String(e))))
      .finally(() => setLoading(false));
  }, [runId, JSON.stringify(opts)]);

  return { logs, loading, error };
}

export type { AgentRun, LogEvent, CheckpointInfo, Alert };
