import React, { useState } from 'react';
import { Routes, Route, useNavigate } from 'react-router-dom';
import type { AgentRun } from './types.js';
import Layout from './components/Layout.js';
import DashboardView from './components/DashboardView.js';
import RunDetail from './components/RunDetail.js';

function App() {
  const navigate = useNavigate();
  const [runs, setRuns] = useState<AgentRun[]>([]);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);

  const handleSelectRun = (runId: string) => {
    setSelectedRunId(runId);
    navigate(`/runs/${runId}`);
  };

  return (
    <Routes>
      <Route
        path="/"
        element={
          <Layout
            runs={runs}
            selectedRunId={selectedRunId}
            onSelectRun={handleSelectRun}
          />
        }
      >
        <Route index element={<DashboardView setRuns={setRuns} />} />
        <Route
          path="runs/:runId"
          element={<RunDetail />}
        />
      </Route>
      <Route path="*" element={<div>404 Not Found</div>} />
    </Routes>
  );
}

export default App;
