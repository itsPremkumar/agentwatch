import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import type { AgentRun, Alert, Checkpoint, LogEvent } from '../types.js';
import { useSSE } from '../hooks/index.js';
import LiveRunViewer from './LiveRunViewer.js';
import CheckpointTimeline from './CheckpointTimeline.js';
import AlertPanel from './AlertPanel.js';

export function RunDetail() {
  const { runId } = useParams<{ runId: string }>();
  const [run, setRun] = useState<AgentRun | null>(null);
  const [logs, setLogs] = useState<LogEvent[]>([]);
  const [checkpoints, setCheckpoints] = useState<Checkpoint[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const sse = useSSE(`/api/events?runId=${runId ?? ''}`);

  // Fetch initial run data
  useEffect(() => {
    if (!runId) return;

    const fetchRun = async () => {
      try {
        const res = await fetch(`/api/runs/${runId}`);
        const data = await res.json();
        setRun(data.run);
      } catch {
        // ignore
      }
    };

    const fetchLogs = async () => {
      try {
        const res = await fetch(`/api/runs/${runId}/logs`);
        const data = await res.json();
        setLogs(data.logs ?? []);
      } catch {
        // ignore
      }
    };

    const fetchCheckpoints = async () => {
      try {
        const res = await fetch(`/api/runs/${runId}/checkpoints`);
        const data = await res.json();
        setCheckpoints(data.checkpoints ?? []);
      } catch {
        // ignore
      }
    };

    const fetchAlerts = async () => {
      try {
        const res = await fetch(`/api/runs/${runId}/alerts`);
        const data = await res.json();
        setAlerts(data.alerts ?? []);
      } catch {
        // ignore
      }
    };

    fetchRun();
    fetchLogs();
    fetchCheckpoints();
    fetchAlerts();
  }, [runId]);

  // Handle SSE live updates
  useEffect(() => {
    if (!sse.data || !runId) return;

    const evt = sse.data as { event: string; data: unknown };
    if (evt.event === 'agent-run-updated') {
      setRun(evt.data as AgentRun);
    } else if (evt.event === 'log-event') {
      const log = evt.data as LogEvent;
      if (log.runId === runId) {
        setLogs((prev) => [...prev, log]);
      }
    } else if (evt.event === 'checkpoint-created') {
      const cp = evt.data as Checkpoint;
      if (cp.runId === runId) {
        setCheckpoints((prev) => [...prev, cp]);
      }
    } else if (evt.event === 'alert-created') {
      const alert = evt.data as Alert;
      if (alert.runId === runId) {
        setAlerts((prev) => [alert, ...prev]);
      }
    }
  }, [sse.data, runId]);

  const handleAcknowledge = (alertId: string) => {
    fetch(`/api/alerts/${alertId}/acknowledge`, { method: 'POST' }).catch(() => {
      // ignore
    });
    setAlerts((prev) =>
      prev.map((a) => (a.id === alertId ? { ...a, acknowledged: true } : a))
    );
  };

  const handleSelectCheckpoint = (cp: Checkpoint) => {
    // Could show checkpoint details modal
    console.log('Selected checkpoint:', cp.id);
  };

  if (!run) {
    return (
      <div className="text-center py-8" data-testid="loading-run">
        Loading run details...
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full gap-6" data-testid="run-detail">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold" data-testid="run-name">
          {run.agentName} — {run.runId.slice(0, 8)}
        </h2>
        <span
          className="text-xs px-3 py-1 rounded-full bg-gray-100"
          data-testid="run-status"
        >
          {run.status.toUpperCase()}
        </span>
      </div>

      <div className="grid grid-cols-4 gap-4 text-sm">
        <div data-testid="run-step">
          <span className="text-gray-500">Step:</span> {run.currentStep} / {run.maxSteps}
        </div>
        <div data-testid="run-cost">
          <span className="text-gray-500">Cost:</span> ${run.cost.toFixed(4)}
        </div>
        <div data-testid="run-created">
          <span className="text-gray-500">Created:</span> {new Date(run.createdAt).toLocaleString()}
        </div>
        <div data-testid="run-started">
          <span className="text-gray-500">Started:</span> {run.startedAt ? new Date(run.startedAt).toLocaleString() : '—'}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-6 h-full">
        <div className="col-span-2 h-96">
          <LiveRunViewer runId={run.runId} />
        </div>
        <div className="space-y-6">
          <div className="h-48" data-testid="checkpoint-section">
            <h3 className="text-sm font-semibold mb-2">Checkpoints</h3>
            <CheckpointTimeline
              checkpoints={checkpoints}
              onCheckpointSelect={handleSelectCheckpoint}
            />
          </div>
          <div className="h-48" data-testid="alert-section">
            <AlertPanel
              alerts={alerts}
              onAcknowledge={handleAcknowledge}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export default RunDetail;
