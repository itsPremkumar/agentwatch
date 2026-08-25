import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import './index.css';

function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-gray-900 text-white p-6">
        <h1 className="text-2xl font-bold mb-4">AgentWatch Dashboard</h1>
        <nav className="mb-4">
          <Link to="/" className="text-blue-400 hover:underline">Home</Link>
        </nav>
        <Routes>
          <Route path="/" element={<div>AgentWatch observability dashboard — coming soon.</div>} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
