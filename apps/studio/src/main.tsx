import React from 'react';
import { createRoot } from 'react-dom/client';

function Studio() {
  return (
    <div>
      <h1>AgentWatch Studio</h1>
      <p>Agent dev playground with live trace — coming soon.</p>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<Studio />);
