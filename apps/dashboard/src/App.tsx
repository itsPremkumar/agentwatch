import { Routes, Route, NavLink, Outlet } from "react-router-dom";
import { AgentList } from "./pages/agent-list.js";
import { RunViewer } from "./pages/run-viewer.js";
import { AlertPanel } from "./pages/alert-panel.js";

export function App() {
  return (
    <div className="min-h-screen bg-slate-50">
      <nav className="flex items-center gap-4 bg-white px-4 py-2 shadow">
        <NavLink to="/" className={({ isActive }) => (isActive ? "text-blue-600 font-bold" : "text-slate-600 hover:text-blue-600")}>
          Agents
        </NavLink>
        <NavLink to="/alerts" className={({ isActive }) => (isActive ? "text-blue-600 font-bold" : "text-slate-600 hover:text-blue-600")}>
          Alerts
        </NavLink>
        <span className="ml-auto text-sm text-slate-500">AgentWatch</span>
      </nav>
      <main>
        <Routes>
          <Route path="/" element={<AgentList />} />
          <Route path="/run/:runId" element={<RunViewer />} />
          <Route path="/alerts" element={<AlertPanel />} />
        </Routes>
      </main>
    </div>
  );
}
