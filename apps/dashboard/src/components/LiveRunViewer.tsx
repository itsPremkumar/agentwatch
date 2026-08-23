import React, { useEffect, useRef } from 'react';
import type { LogEvent } from '../types.js';
import { useRunLogs } from '../hooks/index.js';

interface LiveRunViewerProps {
  runId: string;
  /** Allow passing logs directly (e.g. from SSE). */
  liveLogs?: LogEvent[];
}

const levelColors: Record<LogEvent['level'], string> = {
  info: 'text-blue-600',
  warn: 'text-amber-600',
  error: 'text-red-600',
  debug: 'text-gray-500',
};

const levelLabels: Record<LogEvent['level'], string> = {
  info: 'INFO',
  warn: 'WARN',
  error: 'ERROR',
  debug: 'DEBUG',
};

export function LiveRunViewer({ runId, liveLogs = [] }: LiveRunViewerProps) {
  const { logs, isLoading, error } = useRunLogs(runId);
  const bottomRef = useRef<HTMLDivElement>(null);

  // Combine REST logs with live logs
  const allLogs: LogEvent[] = [...logs, ...liveLogs];

  // Auto-scroll to bottom
  useEffect(() => {
    if (bottomRef.current) {
      bottomRef.current.scrollIntoView?.({ behavior: 'smooth' });
    }
  }, [allLogs]);

  if (error) {
    return (
      <div className="p-4 text-red-600" data-testid="run-viewer-error">
        Error loading logs: {error.message}
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full" data-testid="live-run-viewer">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-lg font-semibold">Live Run Viewer</h3>
        {isLoading && <span className="text-sm text-gray-500">Loading…</span>}
      </div>

      <div className="flex-1 overflow-y-auto bg-gray-50 rounded-lg p-3 font-mono text-sm">
        {allLogs.length === 0 ? (
          <div className="text-center py-8 text-gray-400" data-testid="no-logs">
            No log events yet
          </div>
        ) : (
          <div className="space-y-2">
            {allLogs.map((log, idx) => (
              <div
                key={`${log.timestamp}-${idx}`}
                className="flex items-start gap-3"
                data-testid="log-entry"
              >
                <span
                  className={`text-xs font-medium min-w-[50px] ${levelColors[log.level]}`}
                  data-testid={`log-level-${log.level}`}
                >
                  {levelLabels[log.level]}
                </span>
                <span className="text-xs text-gray-500 min-w-[80px]">
                  {new Date(log.timestamp).toLocaleTimeString()}
                </span>
                <span className="flex-1 break-words" data-testid="log-message">
                  {log.message}
                </span>
                {log.tool && (
                  <span
                    className="text-xs bg-gray-200 px-1 rounded"
                    data-testid="log-tool"
                  >
                    {log.tool}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}

export default LiveRunViewer;
