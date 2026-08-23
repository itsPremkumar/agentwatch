import React, { useEffect, useState } from 'react';
import type { AgentRun } from '../types.js';
import { useSSE } from '../hooks/index.js';
import LiveRunViewer from './LiveRunViewer.js';

interface DashboardViewProps {
  setRuns: React.Dispatch<React.SetStateAction<AgentRun[]>>;
}

export function DashboardView({ setRuns }: DashboardViewProps) {
  const [selectedRun, setSelectedRun] = useState<AgentRun | null>(null);
  const sse = useSSE('/api/events');

  // Parse SSE events to populate runs and live logs
  useEffect(() => {
    if (!sse.data) return;

    const evt = sse.data as { event: string; data: unknown };
    if (evt.event === 'agent-run-updated' || evt.event === 'agent-run-created') {
      const run = evt.data as AgentRun;
      setRuns((prev) => {
        const exists = prev.find((r) => r.runId === run.runId);
        if (exists) {
          return prev.map((r) => (r.runId === run.runId ? run : r));
        }
        return [...prev, run];
      });
    }
  }, [sse.data, sse.isConnected]);

  // Auto-select first running agent
  useEffect(() => {
    setRuns((prev) => {
      if (prev.length > 0 && !selectedRun) {
        const first = prev.find((r) => r.status === 'running') ?? prev[0]!;
        setSelectedRun(first);
      }
      return prev;
    });
  }, [selectedRun, setRuns]);

  return (
    <div className="h-full flex flex-col" data-testid="dashboard-view">
      <div className="mb-4">
        <h1 className="text-2xl font-bold">AgentWatch Dashboard</h1>
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <span
            className={`w-2 h-2 rounded-full ${sse.isConnected ? 'bg-green-500' : 'bg-red-500'}`}
          />
          <span>{sse.isConnected ? 'Connected' : 'Disconnected'}</span>
        </div>
      </div>

      {selectedRun ? (
        <div className="flex-1" data-testid="live-viewer-container">
          <LiveRunViewer runId={selectedRun.runId} />
        </div>
      ) : (
        <div className="text-center py-12 text-gray-400" data-testid="no-run-selected">
          Select an agent run from the sidebar
        </div>
      )}
    </div>
  );
}

export default DashboardView;
