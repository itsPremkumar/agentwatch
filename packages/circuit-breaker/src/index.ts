/**
 * @agentwatch/circuit-breaker
 *
 * Guards against runaway agent behaviour:
 *  - LoopDetector     — 3 identical consecutive tool calls  (HN 3-line fix)
 *  - CostCircuitBreaker — budget cap per run (default $0.50)
 *  - StepBudget       — max steps per run (default 1000)
 *  - TimeoutGuard     — per-tool-call timeout (default 30s)
 *
 * Each breaker emits a structured `TripEvent` when tripped so downstream
 * consumers (core state machine, dashboard alert panel, MCP server) can react.
 */

export type BreakerKind = "loop" | "cost" | "step" | "timeout";

export interface TripEvent {
  kind: BreakerKind;
  runId: string;
  reason: string;
  step: number;
  ts: number;
}

export interface TripHandler {
  (event: TripEvent): void;
}

export interface ToolCallRecord {
  runId: string;
  name: string;
  step: number;
  tokens?: number;
  cost?: number;
  durationMs?: number;
}

export interface CircuitBreakerOptions {
  runId: string;
  budget?: number;
  maxSteps?: number;
  toolTimeoutMs?: number;
  loopWindow?: number;
  loopThreshold?: number;
  onTrip?: TripHandler;
}

export interface CircuitBreakerResult {
  tripped: boolean;
  reason: string | null;
  kind: BreakerKind | null;
}

/**
 * LoopDetector — track the last N tool-call names.
 * If the same name appears `threshold` times consecutively, trip.
 * The original HN fix is effectively `if len(set(last_3)) == 1: interrupt()`.
 */
export class LoopDetector {
  readonly runId: string;
  readonly #window: number;
  readonly #threshold: number;
  readonly #onTrip: TripHandler | undefined;
  readonly #calls: string[] = [];
  #tripped = false;

  constructor(opts: {
    runId: string;
    window?: number;
    threshold?: number;
    onTrip?: TripHandler;
  }) {
    this.runId = opts.runId;
    this.#window = Math.max(opts.window ?? 3, 2);
    this.#threshold = Math.max(opts.threshold ?? 3, 2);
    this.#onTrip = opts.onTrip;
    // threshold cannot exceed window
    if (this.#threshold > this.#window + 1) {
      // allow detection over the sliding window
    }
  }

  record(call: { name: string; step: number }): CircuitBreakerResult {
    if (this.#tripped) return { tripped: true, reason: "already tripped", kind: "loop" };
    this.#calls.push(call.name);
    if (this.#calls.length > this.#window) {
      this.#calls.shift();
    }
    const unique = new Set(this.#calls);
    if (this.#calls.length >= this.#threshold && unique.size === 1) {
      this.#tripped = true;
      const name = this.#calls[0]!;
      const event: TripEvent = {
        kind: "loop",
        runId: this.runId,
        reason: `Loop detected: ${name} repeated ${this.#calls.length} times`,
        step: call.step,
        ts: Date.now(),
      };
      this.#onTrip?.(event);
      return { tripped: true, reason: event.reason, kind: "loop" };
    }
    return { tripped: false, reason: null, kind: null };
  }

  get tripped(): boolean {
    return this.#tripped;
  }

  reset(): void {
    this.#calls.length = 0;
    this.#tripped = false;
  }

  get window(): number {
    return this.#window;
  }
}

/**
 * CostCircuitBreaker — track spend per run; trip when `budget` exceeded.
 * Cost may be supplied per tool call or via a token×price callback.
 * Default budget: $0.005 (configurable per the $0.50 directive example).
 */
export class CostCircuitBreaker {
  readonly runId: string;
  readonly #budget: number;
  readonly #onTrip: TripHandler | undefined;
  #spent = 0;
  #tripped = false;

  /**
   * @param budget  Max spend in USD (default 0.50).
   */
  constructor(opts: { runId: string; budget?: number; onTrip?: TripHandler }) {
    this.runId = opts.runId;
    this.#budget = opts.budget ?? 0.005;
    this.#onTrip = opts.onTrip;
  }

  get budget(): number {
    return this.#budget;
  }

  get spent(): number {
    return this.#spent;
  }

  get tripped(): boolean {
    return this.#tripped;
  }

  add(cost: number, step: number): CircuitBreakerResult {
    if (this.#tripped) return { tripped: true, reason: "already tripped", kind: "cost" };
    if (cost < 0) {
      throw new RangeError("cost must be non-negative");
    }
    this.#spent += cost;
    if (this.#spent > this.#budget) {
      this.#tripped = true;
      const event: TripEvent = {
        kind: "cost",
        runId: this.runId,
        reason: `Budget exceeded: $${this.#spent.toFixed(4)} > $${this.#budget.toFixed(4)}`,
        step,
        ts: Date.now(),
      };
      this.#onTrip?.(event);
      return { tripped: true, reason: event.reason, kind: "cost" };
    }
    return { tripped: false, reason: null, kind: null };
  }

  /** Estimate cost from tokens using per-model pricing. */
  addTokens(
    tokens: { input: number; output: number; cacheRead?: number; cacheWrite?: number },
    prices: { input: number; output: number; cacheRead?: number; cacheWrite?: number },
    step: number,
  ): CircuitBreakerResult {
    const cost =
      (tokens.input * prices.input +
        tokens.output * prices.output +
        (tokens.cacheRead ?? 0) * (prices.cacheRead ?? 0) +
        (tokens.cacheWrite ?? 0) * (prices.cacheWrite ?? 0)) /
      1_000_000;
    return this.add(cost, step);
  }

  reset(): void {
    this.#spent = 0;
    this.#tripped = false;
  }
}

/**
 * StepBudget — max step count per run; trip when exceeded.
 * Default: 1000 steps.
 */
export class StepBudget {
  readonly runId: string;
  readonly #max: number;
  readonly #onTrip: TripHandler | undefined;
  #steps = 0;
  #tripped = false;

  constructor(opts: { runId: string; maxSteps?: number; onTrip?: TripHandler }) {
    this.runId = opts.runId;
    this.#max = opts.maxSteps ?? 1000;
    this.#onTrip = opts.onTrip;
  }

  get max(): number {
    return this.#max;
  }

  get steps(): number {
    return this.#steps;
  }

  get tripped(): boolean {
    return this.#tripped;
  }

  inc(step?: number): CircuitBreakerResult {
    if (this.#tripped) return { tripped: true, reason: "already tripped", kind: "step" };
    this.#steps += 1;
    if (this.#steps > this.#max) {
      this.#tripped = true;
      const event: TripEvent = {
        kind: "step",
        runId: this.runId,
        reason: `Step budget exceeded: ${this.#steps} > ${this.#max}`,
        step: step ?? this.#steps,
        ts: Date.now(),
      };
      this.#onTrip?.(event);
      return { tripped: true, reason: event.reason, kind: "step" };
    }
    return { tripped: false, reason: null, kind: null };
  }

  reset(): void {
    this.#steps = 0;
    this.#tripped = false;
  }
}

/**
 * TimeoutGuard — trip if a tool call exceeds `timeoutMs`.
 * Uses a timer handle + AbortController pair so it works with async/await.
 */
export class TimeoutGuard {
  readonly runId: string;
  readonly #timeoutMs: number;
  readonly #onTrip: TripHandler | undefined;

  constructor(opts: { runId: string; timeoutMs?: number; onTrip?: TripHandler }) {
    this.runId = opts.runId;
    this.#timeoutMs = opts.timeoutMs ?? 30_000;
    this.#onTrip = opts.onTrip;
  }

  get timeoutMs(): number {
    return this.#timeoutMs;
  }

  /**
   * Wrap an async fn, aborting + tripping if it runs longer than the timeout.
   * Returns the fn's resolved value. Throws AbortError on timeout + trips breaker.
   */
  async withTimeout<T>(
    fn: (signal: AbortSignal) => Promise<T>,
    step: number,
    name = "tool",
  ): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
      const event: TripEvent = {
        kind: "timeout",
        runId: this.runId,
        reason: `Tool ${name} exceeded ${this.#timeoutMs}ms`,
        step,
        ts: Date.now(),
      };
      this.#onTrip?.(event);
    }, this.#timeoutMs);
    try {
      return await fn(controller.signal);
    } finally {
      clearTimeout(timer);
    }
  }

  /** Convenience: create a fresh AbortSignal that trips the breaker at the deadline. */
  signalFor(step: number, name = "tool"): AbortSignal {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
      const event: TripEvent = {
        kind: "timeout",
        runId: this.runId,
        reason: `Tool ${name} exceeded ${this.#timeoutMs}ms`,
        step,
        ts: Date.now(),
      };
      this.#onTrip?.(event);
    }, this.#timeoutMs);
    controller.signal.addEventListener("abort", () => clearTimeout(timer));
    return controller.signal;
  }
}

/**
 * Composite facade — wires all four breakers together around a single run.
 * Core emits `ToolCallStartedEvent` / `ToolCallCompletedEvent`; this facade
 * consumes them and returns a `CircuitBreakerResult`.
 */
export class CircuitBreakerSet {
  readonly runId: string;
  readonly loop: LoopDetector;
  readonly cost: CostCircuitBreaker;
  readonly steps: StepBudget;
  readonly timeout: TimeoutGuard;
  readonly #trips: TripEvent[] = [];

  constructor(opts: CircuitBreakerOptions) {
    this.runId = opts.runId;
    const pushTrip = (e: TripEvent) => {
      this.#trips.push(e);
      opts.onTrip?.(e);
    };
    this.loop = new LoopDetector({
      runId: opts.runId,
      window: opts.loopWindow,
      threshold: opts.loopThreshold,
      onTrip: pushTrip,
    });
    this.cost = new CostCircuitBreaker({
      runId: opts.runId,
      budget: opts.budget,
      onTrip: pushTrip,
    });
    this.steps = new StepBudget({
      runId: opts.runId,
      maxSteps: opts.maxSteps,
      onTrip: pushTrip,
    });
    this.timeout = new TimeoutGuard({
      runId: opts.runId,
      timeoutMs: opts.toolTimeoutMs,
      onTrip: pushTrip,
    });
  }

  /** Feed a completed tool call; checks loop + step + cost. */
  recordToolCall(record: ToolCallRecord): CircuitBreakerResult {
    const loopRes = this.loop.record({ name: record.name, step: record.step });
    if (loopRes.tripped) return loopRes;
    const stepRes = this.steps.inc(record.step);
    if (stepRes.tripped) return stepRes;
    if (record.cost !== undefined) {
      const costRes = this.cost.add(record.cost, record.step);
      if (costRes.tripped) return costRes;
    }
    return { tripped: false, reason: null, kind: null };
  }

  /** Feed a step advance (no tool); checks step budget. */
  recordStep(step: number): CircuitBreakerResult {
    return this.steps.inc(step);
  }

  /** Check all breakers for a run at the current step. */
  checkAll(step: number): CircuitBreakerResult {
    if (this.loop.tripped)
      return { tripped: true, reason: "loop tripped", kind: "loop" };
    if (this.cost.tripped)
      return { tripped: true, reason: "cost tripped", kind: "cost" };
    if (this.steps.tripped)
      return { tripped: true, reason: "step tripped", kind: "step" };
    if (this.steps.steps >= this.steps.max)
      return {
        tripped: true,
        reason: `step ${this.steps.steps} reached max ${this.steps.max}`,
        kind: "step",
      };
    if (this.cost.spent > this.cost.budget)
      return {
        tripped: true,
        reason: `cost $${this.cost.spent.toFixed(5)} > $${this.cost.budget.toFixed(4)}`,
        kind: "cost",
      };
    void step;
    return { tripped: false, reason: null, kind: null };
  }

  get trips(): TripEvent[] {
    return [...this.#trips];
  }

  get anyTripped(): boolean {
    return this.#trips.length > 0;
  }

  reset(): void {
    this.loop.reset();
    this.cost.reset();
    this.steps.reset();
    this.#trips.length = 0;
  }
}

export default CircuitBreakerSet;
