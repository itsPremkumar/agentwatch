import React from 'react';
import type { Checkpoint } from '../types.js';

interface CheckpointTimelineProps {
  checkpoints: Checkpoint[];
  onCheckpointSelect?: (checkpoint: Checkpoint) => void;
}

export function CheckpointTimeline({
  checkpoints,
  onCheckpointSelect,
}: CheckpointTimelineProps) {
  const sorted = [...checkpoints].sort((a, b) => a.step - b.step);

  if (sorted.length === 0) {
    return (
      <div
        className="text-center py-8 text-gray-400"
        data-testid="no-checkpoints"
      >
        No checkpoints recorded
      </div>
    );
  }

  return (
    <div className="relative" data-testid="checkpoint-timeline">
      {/* Vertical line */}
      <div className="absolute left-4 top-0 bottom-0 w-0.5 bg-gray-300" />

      <div className="space-y-6">
        {sorted.map((cp) => (
          <div
            key={cp.id}
            className="relative flex items-start gap-4"
            data-testid={`checkpoint-${cp.step}`}
          >
            <div
              className={`
                w-8 h-8 rounded-full flex items-center justify-center
                text-xs font-bold text-white
                ${cp.status === 'completed' ? 'bg-green-500' : cp.status === 'failed' ? 'bg-red-500' : cp.status === 'pending' ? 'bg-gray-400' : 'bg-amber-500'}
              `}
              data-testid={`checkpoint-circle-${cp.step}`}
            >
              {cp.step}
            </div>

            <div
              className="flex-1 bg-white rounded-lg p-3 border border-gray-200 cursor-pointer hover:shadow-sm"
              onClick={() => onCheckpointSelect?.(cp)}
              data-testid="checkpoint-item"
            >
              <div className="flex items-center justify-between mb-1">
                <span className="font-medium text-sm" data-testid="checkpoint-summary">
                  {cp.summary}
                </span>
                <span
                  className="text-xs text-gray-500"
                  data-testid="checkpoint-status"
                >
                  {cp.status}
                </span>
              </div>

              <div className="flex items-center gap-4 text-xs text-gray-500">
                <span data-testid="checkpoint-time">
                  {new Date(cp.timestamp).toLocaleString()}
                </span>
                <span data-testid="checkpoint-size">
                  {formatSize(cp.stateSize)}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
}

export default CheckpointTimeline;
