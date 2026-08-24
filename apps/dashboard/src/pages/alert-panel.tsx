/**
 * AlertPanel — shows circuit breaker trips, cost overruns, and timeouts.
 * Pulls from /api/alerts (SSE-wired in production).
 */
import { useEffect, useState, type ReactNode } from "react";
import { Badge, Card, Button, StatusIndicator } from "../components/ui/index.js";
import { client, type Alert } from "../api/client.js";

const alertColors: Record<Alert["kind"], string> = {
  loop: "bg-red-50 border-red-200 text-red-800",
  cost: "bg-amber-50 border-amber-200 text-amber-800",
  step: "bg-purple-50 border-purple-200 text-purple-800",
  timeout: "bg-orange-50 border-orange-200 text-orange-800",
};

export function AlertPanel({ max = 20 }: { max?: number }) {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const data = await client.getAlerts();
      setAlerts(data.slice(0, max));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e : new Error(String(e)));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const id = setInterval(load, 5000);
    return () => clearInterval(id);
  }, []);

  const acknowledge = async (id: string) => {
    try {
      await client.acknowledgeAlert(id);
      setAlerts((prev) =>
        prev.map((a) => (a.id === id ? { ...a, acknowledged: true } : a)),
      );
    } catch {
      /* ignore */
    }
  };

  if (error) {
    return <Card className="m-4"><p className="text-red-600">{error.message}</p></Card>;
  }

  return (
    <Card header="Alerts" className="m-4">
      {loading && <p className="text-sm text-slate-500">Loading alerts…</p>}
      {alerts.length === 0 && !loading ? (
        <p className="text-sm text-slate-400">No alerts.</p>
      ) : (
        <ul className="space-y-2">
          {alerts.map((a) => (
            <li
              key={a.id}
              className={`rounded-md border p-3 ${alertColors[a.kind]} ${a.acknowledged ? "opacity-50" : ""}`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Badge variant="outline">{a.kind}</Badge>
                  <span className="font-medium">{a.reason}</span>
                  <StatusIndicator
                    status={a.kind === "loop" ? "error" : a.kind === "cost" ? "warning" : a.kind === "timeout" ? "warning" : "error"}
                  />
                </div>
                {!a.acknowledged && (
                  <Button size="sm" variant="outline" onClick={() => acknowledge(a.id)}>
                    Ack
                  </Button>
                )}
              </div>
              <div className="mt-1 text-xs text-slate-600">
                run {a.runId.slice(0, 8)}… · step {a.step} · {new Date(a.ts).toLocaleTimeString()}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
