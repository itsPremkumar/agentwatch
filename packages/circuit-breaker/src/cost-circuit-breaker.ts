/**
 * CostCircuitBreaker — trips when cumulative cost exceeds a budget cap.
 *
 * Default budget: $0.50 per run. Prevents runaway cost burn
 * (Research #6: "$5-8/request cost burn with no visibility WHY").
 */

export interface CostRecord {
  /** Unix timestamp (ms) when the cost was incurred. */
  timestamp: number;
  /** The tool or step that produced the cost. */
  source: string;
  /** Cost in USD. */
  amount: number;
  /** Optional metadata: tokens, model, etc. */
  metadata: Record<string, unknown> | undefined;
}

export interface CostCircuitBreakerConfig {
  /** Maximum USD allowed before tripping. Default 0.50. */
  budget: number;
  /** Whether the breaker auto-resets after a grace period. Default false. */
  autoReset?: boolean;
  /** Grace period in ms for auto-reset. Default 300_000 (5 min). */
  resetGraceMs?: number;
}

export interface TripResult {
  /** True if the circuit has been tripped. */
  tripped: boolean;
  /** Total accumulated cost so far. */
  totalCost: number;
  /** Remaining budget (can be negative if over). */
  remainingBudget: number;
  /** Reason if tripped; undefined otherwise. */
  reason: string | undefined;
}

const DEFAULT_CONFIG: CostCircuitBreakerConfig = {
  budget: 0.5,
  autoReset: false,
  resetGraceMs: 300_000,
};

export class CostCircuitBreaker {
  private readonly config: CostCircuitBreakerConfig;
  private totalCost: number = 0;
  private readonly records: CostRecord[] = [];
  private tripped: boolean = false;
  private trippedAt: number = 0;

  constructor(config?: Partial<CostCircuitBreakerConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };

    if (this.config.budget <= 0) {
      throw new Error('CostCircuitBreaker: budget must be > 0');
    }
    if (this.config.resetGraceMs !== undefined && this.config.resetGraceMs <= 0) {
      throw new Error('CostCircuitBreaker: resetGraceMs must be > 0');
    }
  }

  /**
   * Record a cost and check the circuit.
   * Returns a TripResult. If the breaker was already tripped,
   * the result will still have tripped=true.
   */
  recordCost(
    amount: number,
    source: string,
    timestamp: number = Date.now(),
    metadata?: Record<string, unknown>
  ): TripResult {
    if (typeof amount !== 'number' || amount < 0) {
      throw new Error('CostCircuitBreaker: amount must be a non-negative number');
    }
    if (!source || typeof source !== 'string') {
      throw new Error('CostCircuitBreaker: source must be a non-empty string');
    }

    // If already tripped and no auto-reset, short-circuit
    if (this.tripped && !this.config.autoReset) {
      return this.buildResult(amount, source, timestamp, undefined);
    }

    // Check auto-reset grace period
    if (this.tripped && this.config.autoReset) {
      const elapsed = timestamp - this.trippedAt;
      if (elapsed >= (this.config.resetGraceMs ?? 300_000)) {
        this.reset();
      }
    }

    this.totalCost += amount;
    this.records.push({ timestamp, source, amount, metadata });

    let tripReason: string | undefined;

    if (this.totalCost >= this.config.budget) {
      this.tripped = true;
      this.trippedAt = timestamp;
      tripReason = `Cost budget exceeded: $${this.totalCost.toFixed(4)} >= $${this.config.budget.toFixed(4)} budget (source: ${source})`;
    }

    return this.buildResult(amount, source, timestamp, tripReason);
  }

  private buildResult(
    amount: number,
    source: string,
    timestamp: number,
    tripReason?: string
  ): TripResult {
    void amount;
    void source;
    void timestamp;
    const remaining = this.config.budget - this.totalCost;
    return {
      tripped: this.tripped,
      totalCost: this.totalCost,
      remainingBudget: remaining,
      reason: tripReason ?? (this.tripped
        ? `Circuit tripped: total $${this.totalCost.toFixed(4)} >= $${this.config.budget.toFixed(4)}`
        : undefined),
    };
  }

  /** Returns the current trip state without recording anything. */
  check(): TripResult {
    const remaining = this.config.budget - this.totalCost;
    return {
      tripped: this.tripped,
      totalCost: this.totalCost,
      remainingBudget: remaining,
      reason: this.tripped
        ? `Circuit tripped: total $${this.totalCost.toFixed(4)} >= $${this.config.budget.toFixed(4)}`
        : undefined,
    };
  }

  /** Resets the circuit to a fresh state. */
  reset(): void {
    this.totalCost = 0;
    this.records.length = 0;
    this.tripped = false;
    this.trippedAt = 0;
  }

  /** All cost records in order. */
  getRecords(): readonly CostRecord[] {
    return [...this.records];
  }

  /** Total accumulated cost. */
  get total(): number {
    return this.totalCost;
  }
}
