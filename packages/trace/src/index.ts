/**
 * AgentWatch Trace — causality tracing engine.
 *
 * Captures WHY an agent made a decision, not just WHAT it did.
 * Builds a TraceGraph from DecisionTraceEvent records.
 */

/**
 * A single decision trace event capturing the agent's reasoning.
 */
export interface DecisionTraceEvent {
  /** UUIDv7 identifying this trace event. */
  id: string;
  /** The run_id this trace belongs to. */
  runId: string;
  /** ISO timestamp. */
  ts: string;
  /** The decision or action taken. */
  decision: string;
  /** Reasoning chain that led to this decision. */
  reasoning: string;
  /** Causal parent trace event id (for graph construction). */
  parentId?: string;
  /** Tool call details if applicable. */
  toolCall?: {
    name: string;
    arguments: Record<string, unknown>;
  };
}

/**
 * A node in the causality trace graph.
 */
export interface TraceNode {
  event: DecisionTraceEvent;
  children: TraceNode[];
}

/**
 * A graph of causality trace events.
 */
export class TraceGraph {
  private nodes: Map<string, TraceNode> = new Map();

  /** Add a trace event to the graph. */
  add(event: DecisionTraceEvent): void {
    const node: TraceNode = { event, children: [] };
    this.nodes.set(event.id, node);
    if (event.parentId && this.nodes.has(event.parentId)) {
      this.nodes.get(event.parentId)!.children.push(node);
    }
  }

  /** Get a node by event id. */
  get(id: string): TraceNode | undefined {
    return this.nodes.get(id);
  }

  /** Export the graph as a serializable object. */
  toJSON(): Record<string, unknown> {
    const roots = [...this.nodes.values()].filter(
      (n) => !n.event.parentId || !this.nodes.has(n.event.parentId)
    );
    return { nodes: this.nodes.size, roots: roots.length };
  }
}

/**
 * Subscribes to agent log events and builds a causality trace.
 */
export class CausalityTracer {
  public graph = new TraceGraph();

  /** Process an agent log event and capture traceable decisions. */
  trace(event: { id: string; runId: string; type: string; payload: Record<string, unknown> }): void {
    void event;
  }
}

export { DecisionTraceEvent, TraceGraph, TraceNode, CausalityTracer };
