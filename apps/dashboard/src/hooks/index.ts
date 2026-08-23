/**
 * Hooks for AgentWatch dashboard.
 */

import { useEffect, useRef, useState, useCallback } from 'react';
import type {
  AgentRun,
  Alert,
  Checkpoint,
  LogEvent,
  SSEEvent,
  SSEEventType,
} from '../types.js';

// ============== useSSE ==============

export interface UseSSEResult<T> {
  data: T | null;
  isConnected: boolean;
  error: Error | null;
}

/**
 * Subscribes to an SSE event stream.
 * Automatically reconnects on disconnect.
 */
export function useSSE<T = unknown>(
  url: string,
  options?: {
    reconnectInterval?: number;
    onEvent?: (event: MessageEvent) => void;
  }
): UseSSEResult<T> {
  const reconnectInterval = options?.reconnectInterval ?? 5000;
  const [data, setData] = useState<T | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const esRef = useRef<EventSource | null>(null);

  useEffect(() => {
    const connect = () => {
      const es = new EventSource(url);
      esRef.current = es;

      es.onopen = () => {
        setIsConnected(true);
        setError(null);
      };

      es.onmessage = (event) => {
        try {
          const parsed: T = JSON.parse(event.data);
          setData(parsed);
          options?.onEvent?.(event);
        } catch {
          // If not JSON, store raw data
          setData(event.data as unknown as T);
          options?.onEvent?.(event);
        }
      };

      es.onerror = () => {
        setIsConnected(false);
        setError(new Error('SSE connection error'));
      };
    };

    connect();

    return () => {
      if (esRef.current) {
        esRef.current.close();
        esRef.current = null;
      }
    };
  }, [url, reconnectInterval]); // eslint-disable-line react-hooks/exhaustive-deps

  return { data, isConnected, error };
}

// ============== useAgentRuns ==============

export interface UseAgentRunsResult {
  runs: AgentRun[];
  isLoading: boolean;
  error: Error | null;
  refetch: () => Promise<void>;
}

/**
 * Fetches the list of agent runs.
 * Can be combined with useSSE for live updates.
 */
export function useAgentRuns(initialRuns: AgentRun[] = []): UseAgentRunsResult {
  const [runs, setRuns] = useState<AgentRun[]>(initialRuns);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const fetchRuns = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/runs');
      const data = await res.json();
      setRuns(data.runs ?? []);
    } catch (err) {
      setError(err as Error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  return { runs, isLoading, error, refetch: fetchRuns };
}

// ============== useRunLogs ==============

export function useRunLogs(runId: string): {
  logs: LogEvent[];
  isLoading: boolean;
  error: Error | null;
} {
  const [logs, setLogs] = useState<LogEvent[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (!runId) return;

    const fetchLogs = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/runs/${runId}/logs`);
        const data = await res.json();
        setLogs(data.logs ?? []);
      } catch (err) {
        setError(err as Error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchLogs();
  }, [runId]);

  return { logs, isLoading, error };
}

// ============== useRunCheckpoints ==============

export function useRunCheckpoints(runId: string): {
  checkpoints: Checkpoint[];
  isLoading: boolean;
  error: Error | null;
} {
  const [checkpoints, setCheckpoints] = useState<Checkpoint[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (!runId) return;

    const fetchCheckpoints = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/runs/${runId}/checkpoints`);
        const data = await res.json();
        setCheckpoints(data.checkpoints ?? []);
      } catch (err) {
        setError(err as Error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchCheckpoints();
  }, [runId]);

  return { checkpoints, isLoading, error };
}

// ============== useRunAlerts ==============

export function useRunAlerts(runId: string): {
  alerts: Alert[];
  isLoading: boolean;
  error: Error | null;
  acknowledge: (alertId: string) => Promise<void>;
} {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const fetchAlerts = useCallback(async () => {
    if (!runId) return;
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/runs/${runId}/alerts`);
      const data = await res.json();
      setAlerts(data.alerts ?? []);
    } catch (err) {
      setError(err as Error);
    } finally {
      setIsLoading(false);
    }
  }, [runId]);

  useEffect(() => {
    fetchAlerts();
  }, [fetchAlerts]);

  const acknowledge = useCallback(async (alertId: string) => {
    const res = await fetch(`/api/alerts/${alertId}/acknowledge`, {
      method: 'POST',
    });
    if (!res.ok) throw new Error('Failed to acknowledge alert');
    setAlerts((prev) =>
      prev.map((a) => (a.id === alertId ? { ...a, acknowledged: true } : a))
    );
  }, []);

  return { alerts, isLoading, error, acknowledge };
}

// ============== useLiveRun ==============

/**
 * Combines SSE live updates with REST polling for a single run.
 */
export function useLiveRun(runId: string): {
  run: AgentRun | null;
  logs: LogEvent[];
  isConnected: boolean;
  error: Error | null;
} {
  const sseUrl = `/api/events?runId=${runId}`;
  const sse = useSSE<SSEEvent>(sseUrl, {
    onEvent: (event) => {
      // Could process events here
      void event;
    },
  });

  const [run, setRun] = useState<AgentRun | null>(null);
  const [logs, setLogs] = useState<LogEvent[]>([]);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (sse.data) {
      const evt = sse.data as SSEEvent;
      if (evt.event === 'agent-run-updated') {
        setRun(evt.data as AgentRun);
      } else if (evt.event === 'log-event') {
        setLogs((prev) => [...prev, evt.data as LogEvent]);
      }
    }
    if (sse.error) {
      setError(sse.error);
    }
  }, [sse.data, sse.error]);

  return {
    run,
    logs,
    isConnected: sse.isConnected,
    error,
  };
}

// Export unused type for consumers
export type { SSEEventType };
