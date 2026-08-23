import React, { useEffect, useState } from 'react';
import type { AgentRun } from '../types.js';
import { useSSE } from '../hooks/index.js';
import AgentRunCard from './AgentRunCard.js';

interface AgentListProps {
  initialRuns?: AgentRun[];
  onSelectRun?: (runId: string) => void;
  /** Override SSE URL. Defaults to '/api/events'. */
  eventUrl?: string;
}

export function AgentList({
  initialRuns = [],
  onSelectRun,
  eventUrl = '/api/events',
}: AgentListProps) {
  const [runs, setRuns] = useState<AgentRun[]>(initialRuns);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const sse = useSSE(eventUrl);

  // Fetch initial runs
  useEffect(() => {
    if (initialRuns.length > 0) {
      setRuns(initialRuns);
      return;
    }

    const fetchRuns = async () => {
      try {
        const res = await fetch('/api/runs');
        const data = await res.json();
        setRuns(data.runs ?? []);
      } catch {
        // Ignore fetch errors in component — SSE will provide updates
      }
    };

    fetchRuns();
  }, [initialRuns]);

  // Handle SSE events for live updates
  useEffect(() => {
    if (!sse.data) return;

    const evt = sse.data as { event: string; data: AgentRun };
    if (evt.event === 'agent-run-updated' || evt.event === 'agent-run-created') {
      const updatedRun = evt.data;
      setRuns((prev) => {
        const exists = prev.find((r) => r.runId === updatedRun.runId);
        if (exists) {
          return prev.map((r) => (r.runId === updatedRun.runId ? updatedRun : r));
        }
        return [...prev, updatedRun];
      });
    } else if (evt.event === 'agent-run-deleted') {
      const deleted = evt.data as { runId: string };
      setRuns((prev) => prev.filter((r) => r.runId !== deleted.runId));
    }
  }, [sse.data]);

  const handleSelect = (run: AgentRun) => {
    setSelectedRunId(run.runId);
    onSelectRun?.(run.runId);
  };

  return (
    <div className="flex flex-col h-full" data-testid="agent-list">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Active Agents</h2>
        <div
          className={`w-2 h-2 rounded-full ${sse.isConnected ? 'bg-green-500' : 'bg-red-500'}`}
          data-testid="connection-status"
        />
      </div>

      {runs.length === 0 ? (
        <div className="text-center py-8 text-gray-500" data-testid="empty-state">
          No agent runs yet
        </div>
      ) : (
        <div className="space-y-3 overflow-y-auto flex-1">
          {runs.map((run) => (
            <AgentRunCard
              key={run.runId}
              run={run}
              onClick={handleSelect}
              isSelected={selectedRunId === run.runId}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default AgentList;
