/**
 * @agentwatch/cli — Adapter layer.
 *
 * `wrapAgent` wraps any LangGraph/LangChain/OpenAI-Agents/CrewAI/AutoGen step
 * loop (or a generic executor) so that:
 *  - each tool call is recorded against the LoopDetector + CostCircuitBreaker
 *  - steps are bounded by StepBudget
 *  - each tool call is guarded by TimeoutGuard
 *  - checkpoints are auto-saved every N steps via AgentStateMachine
 *
 * Adapters do NOT replace your framework — they wrap it.
 */
import { AgentStateMachine, openDb, type AgentState, type CircuitBreakerResult } from "@agentwatch/core";
import { CircuitBreakerSet } from "@agentwatch/circuit-breaker";
import { spawn } from "node:child_process";
import { resolve, join } from "node:path";
import { tmpdir } from "node:os";

export type AdapterName =
  | "langgraph"
  | "langchain"
  | "deep-agent"
  | "openai-agents"
  | "crewai"
  | "autogen"
  | "generic";

export interface AdapterOptions {
  budget: number;
  maxSteps: number;
  toolTimeoutMs: number;
  autoCheckpointInterval: number;
  adapter: AdapterName;
}

export interface ExecutionResult {
  runId: string;
  state: AgentState;
  steps: number;
  cost: number;
  trips: CircuitBreakerResult[];
  completed: boolean;
  error?: string;
}

export interface WrappedStepContext {
  state: AgentState;
  step: number;
  breaker: CircuitBreakerSet;
}

export type WrappedExecuteStep = (ctx: WrappedStepContext) => Promise<void> | void;

export const DEFAULTS: Required<
  Pick<AdapterOptions, "budget" | "maxSteps" | "toolTimeoutMs" | "autoCheckpointInterval">
> = {
  budget: 0.5,
  maxSteps: 1000,
  toolTimeoutMs: 30_000,
  autoCheckpointInterval: 10,
};

/**
 * Create a wrapped executor for a generic step function. The caller supplies a
 * `step` callback that receives `{ state, step, breaker }`. We inject circuit
 * breakers + checkpoint hooks into the loop.
 */
export async function wrapAgent(
  machine: AgentStateMachine,
  opts: Partial<AdapterOptions> & { adapter: AdapterName },
  step: WrappedExecuteStep,
): Promise<ExecutionResult> {
  const fullOpts = { ...DEFAULTS, ...opts };
  const breaker = new CircuitBreakerSet({
    runId: machine.runId,
    budget: fullOpts.budget,
    maxSteps: fullOpts.maxSteps,
    toolTimeoutMs: fullOpts.toolTimeoutMs,
    loopWindow: 3,
    loopThreshold: 3,
    onTrip: (event) => {
      machine.recordEvent({
        type: `circuit_breaker_${event.kind}`,
        data: { reason: event.reason, step: event.step },
        timestamp: Date.now(),
      });
    },
  });

  let trips: CircuitBreakerResult[] = [];
  let error: string | undefined;
  let completed = false;

  machine.start();

  try {
    while (machine.state === "running") {
      const stepRes = breaker.steps.inc(machine.step);
      if (stepRes.tripped) {
        trips.push(stepRes);
        machine.fail(`trip:${stepRes.kind}:${stepRes.reason}`);
        error = stepRes.reason ?? stepRes.kind ?? undefined;
        break;
      }

      await step({ state: machine.getState(), step: machine.step, breaker });

      // The step callback may transition state (e.g. complete/fail); only
      // advance the step counter while the run is still active.
      if (machine.state === "running") {
        machine.nextStep();
      }

      const check = breaker.checkAll(machine.step);
      if (check.tripped) {
        trips.push(check);
        machine.fail(`trip:${check.kind}:${check.reason}`);
        error = check.reason ?? check.kind ?? undefined;
        break;
      }

      if (machine.step >= fullOpts.maxSteps) {
        machine.fail(`max steps ${fullOpts.maxSteps} reached`);
        error = `max steps ${fullOpts.maxSteps} reached`;
        break;
      }
    }

    if (machine.state === "running") machine.complete();
    completed = machine.state === "completed";
  } catch (e) {
    error = (e as Error)?.message ?? String(e);
    machine.fail(error);
  }

  return {
    runId: machine.runId,
    state: machine.getState(),
    steps: machine.step,
    cost: breaker.cost.spent,
    trips,
    completed,
    error,
  };
}

/** Record a single tool call through the breakers (used by language adapters). */
export function recordToolCall(
  breaker: CircuitBreakerSet,
  call: { name: string; step: number; cost?: number; runId: string },
): CircuitBreakerResult {
  return breaker.recordToolCall(call);
}

/** Run any JS/TS agent script as a child process, instrumenting it. */
export interface RunOptions extends AdapterOptions {
  script: string;
  runId?: string;
  args: string[];
  dbPath?: string;
}

export function createAgentStateMachine(
  dbPath?: string,
  autoCheckpointInterval = DEFAULTS.autoCheckpointInterval,
): AgentStateMachine {
  const db = openDb(
    dbPath ?? join(tmpdir(), `agentwatch-${Date.now()}.sqlite`),
  );
  return new AgentStateMachine(db, { autoCheckpointInterval });
}

export function spawnAgent(opts: RunOptions): {
  runId: string;
  child: ReturnType<typeof spawn>;
  machine: AgentStateMachine;
  dbPath: string;
} {
  const machine = createAgentStateMachine(opts.dbPath);
  const child = spawn(
    process.execPath,
    [resolve(opts.script), ...opts.args],
    { stdio: ["inherit", "inherit", "inherit"] },
  );
  return {
    runId: machine.runId,
    child,
    machine,
    dbPath: opts.dbPath ?? "",
  };
}
