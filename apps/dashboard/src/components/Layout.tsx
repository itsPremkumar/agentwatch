import React from 'react';
import { Outlet } from 'react-router-dom';
import type { AgentRun } from '../types.js';
import AgentList from './AgentList.js';

interface LayoutProps {
  runs?: AgentRun[];
  selectedRunId?: string | null;
  onSelectRun?: (runId: string) => void;
  eventUrl?: string;
}

export function Layout({
  runs,
  selectedRunId,
  onSelectRun,
  eventUrl,
}: LayoutProps) {
  return (
    <div className="flex h-screen bg-gray-100" data-testid="app-layout">
      {/* Sidebar: Agent List */}
      <aside className="w-80 border-r border-gray-300 bg-white overflow-y-auto">
        <AgentList
          initialRuns={runs}
          onSelectRun={onSelectRun}
          eventUrl={eventUrl}
        />
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto p-6">
        <Outlet />
      </main>
    </div>
  );
}

export default Layout;
