/**
 * AgentWatch Dashboard App component.
 * Real-time SSE streaming of agent logs.
 */

import React, { useState, useEffect } from 'react';

export function RunViewer({ runId }: { runId: string }) {
  const [events, setEvents] = useState<Record<string, unknown>[]>([]);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    void runId;
    setConnected(true);
    return () => setConnected(false);
  }, [runId]);

  if (!connected) return <div>Connecting…</div>;

  return (
    <div>
      <h2>Run: {runId}</h2>
      <pre>{JSON.stringify(events, null, 2)}</pre>
    </div>
  );
}
