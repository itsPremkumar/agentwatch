/**
 * CheckpointTimeline — full-screen view of recovery points for a run,
 * showing each checkpoint's state snapshot + recovery action.
 */
import { useEffect, useState, type ReactNode } from "react";
import { Badge, Card, Button } from "../components/ui/index.js";
import { client, type CheckpointInfo } from "../api/client.js";

export function CheckpointTimeline({ runId }: { runId: string }) {
  const [points, setPoints] = useState<CheckpointInfo[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void client.getCheckpoints(runId).then((pts) => {
      setPoints(pts);
      setLoading(false);
    });
  }, [runId]);

  if (loading) return <p className="p-4 text-sm text-slate-500">Loading checkpoints…</p>;

  return (
    <Card header={`Recovery points for ${runId.slice(0, 12)}…`}>
      {points.length === 0 ? (
        <p className="text-sm text-slate-400">No checkpoints yet.</p>
      ) : (
        <div className="relative border-l-2 border-slate-200 pl-4">
          {points.map((cp, i) => (
            <div key={cp.tag} className="mb-4">
              <div className="flex items-center gap-3">
                <Badge>{cp.tag}</Badge>
                <span className="text-xs text-slate-500">step {cp.step}</span>
                <span className="text-xs text-slate-500">{new Date(cp.ts).toLocaleString()}</span>
                <Button size="sm" variant="outline" onClick={() => alert(`recover via taskwatch recover ${runId} --checkpoint ${cp.tag}`)}>
                  Recover
                </Button>
              </div>
              <pre className="mt-1 max-h-24 overflow-y-auto rounded bg-slate-50 p-1 text-xs">
                {JSON.stringify(cp.state, null, 2)}
              </pre>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
