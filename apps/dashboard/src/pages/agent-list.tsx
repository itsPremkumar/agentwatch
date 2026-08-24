/**
 * AgentList page — real-time agent run list via SSE (poll fallback).
 * Reuses the TrackForge useRuns pattern.
 */
import { Link } from "react-router-dom";
import { Badge, Card, StatusIndicator, Table, TableHead, TableBody, TableRow, TableCell } from "../components/ui/index.js";
import { useRuns } from "../hooks/useAgentWatch.js";

export function AgentList() {
  const { runs, loading, error, refresh } = useRuns(5000);

  if (error) {
    return (
      <Card className="m-4">
        <div className="text-red-600">Error loading runs: {error.message}</div>
      </Card>
    );
  }

  return (
    <div className="p-4">
      <header className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold">AgentWatch — Live Agents</h1>
        <button
          onClick={refresh}
          className="rounded-md bg-slate-200 px-3 py-1 text-sm hover:bg-slate-300"
        >
          Refresh
        </button>
      </header>

      {loading && runs.length === 0 ? (
        <p className="text-slate-500">Loading runs…</p>
      ) : (
        <Card>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell className="font-semibold">Run ID</TableCell>
                <TableCell className="font-semibold">Status</TableCell>
                <TableCell className="font-semibold">Steps</TableCell>
                <TableCell className="font-semibold">Cost</TableCell>
                <TableCell className="font-semibold">Started</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {runs.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-8 text-center text-slate-500">
                    No runs yet. Start one with {"taskwatch run <script>"}
                  </TableCell>
                </TableRow>
              ) : (
                runs.map((run) => (
                  <TableRow key={run.runId}>
                    <TableCell>
                      <Link
                        to={`/run/${run.runId}`}
                        className="font-mono text-blue-600 hover:underline"
                      >
                        {run.runId.slice(0, 8)}…
                      </Link>
                    </TableCell>
                    <TableCell>
                      <StatusIndicator status={run.state === "running" ? "running" : run.state === "completed" ? "success" : run.state === "failed" ? "error" : "idle"} label={run.state} />
                    </TableCell>
                    <TableCell>{run.step}</TableCell>
                    <TableCell>${run.usage?.cost?.toFixed?.(4) ?? "0.0000"}</TableCell>
                    <TableCell>{new Date(run.startedAt).toLocaleTimeString()}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}
