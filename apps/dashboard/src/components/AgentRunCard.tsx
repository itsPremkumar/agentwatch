import React from 'react';
import type { AgentRun } from '../types.js';

interface AgentRunCardProps {
  run: AgentRun;
  onClick?: (run: AgentRun) => void;
  isSelected?: boolean;
}

const statusColors: Record<AgentRun['status'], string> = {
  created: 'bg-gray-100 text-gray-600',
  running: 'bg-blue-100 text-blue-800',
  checkpointed: 'bg-amber-100 text-amber-800',
  recovered: 'bg-purple-100 text-purple-800',
  completed: 'bg-green-100 text-green-800',
  failed: 'bg-red-100 text-red-800',
};

const statusIcons: Record<AgentRun['status'], string> = {
  created: '○',
  running: '▶',
  checkpointed: '◙',
  recovered: '↻',
  completed: '✓',
  failed: '✗',
};

export function AgentRunCard({ run, onClick, isSelected = false }: AgentRunCardProps) {
  const handleClick = () => {
    if (onClick) onClick(run);
  };

  const costFraction = Math.min(run.cost / run.budget, 1);
  const costColor = costFraction < 0.5 ? 'text-green-600' : costFraction < 0.8 ? 'text-amber-600' : 'text-red-600';

  return (
    <div
      className={`
        p-4 rounded-lg border cursor-pointer transition-all
        ${isSelected ? 'border-blue-500 ring-2 ring-blue-200' : 'border-gray-200'}
        ${statusColors[run.status]}
        hover:shadow-md
      `}
      onClick={handleClick}
      data-testid="agent-run-card"
    >
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <span
            className={`text-lg ${
              run.status === 'running' ? 'animate-pulse' : ''
            }`}
            data-testid="status-icon"
          >
            {statusIcons[run.status]}
          </span>
          <span className="font-semibold" data-testid="agent-name">
            {run.agentName}
          </span>
        </div>
        <span
          className={`text-xs px-2 py-1 rounded-full font-medium ${statusColors[run.status]}`}
          data-testid="status-badge"
        >
          {run.status}
        </span>
      </div>

      <div className="text-sm text-gray-700 mb-2" data-testid="run-id">
        Run: {run.runId.slice(0, 8)}
      </div>

      <div className="flex items-center gap-4 text-sm">
        <span data-testid="step-count">
          Step: {run.currentStep} / {run.maxSteps}
        </span>
        <span className={`font-medium ${costColor}`} data-testid="cost">
          ${run.cost.toFixed(2)} / ${run.budget.toFixed(2)}
        </span>
        {run.lastTool && (
          <span className="text-gray-600" data-testid="last-tool">
            Last: {run.lastTool}
          </span>
        )}
      </div>

      {run.lastError && (
        <div
          className="mt-2 text-xs text-red-600 bg-red-50 p-1 rounded"
          data-testid="last-error"
        >
          Error: {run.lastError}
        </div>
      )}
    </div>
  );
}

export default AgentRunCard;
