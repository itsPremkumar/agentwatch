/**
 * StepBudget — tracks the number of steps in a run and trips
 * when the configured maximum is exceeded.
 *
 * Default max steps: 1000. Prevents agents running indefinitely.
 */

export interface StepBudgetConfig {
  /** Maximum steps allowed before tripping. Default 1000. */
  maxSteps: number;
}

export interface BudgetCheckResult {
  /** True if the step budget has been exceeded. */
  exceeded: boolean;
  /** Current step count. */
  stepCount: number;
  /** Remaining steps before trip. 0 if already exceeded. */
  remainingSteps: number;
  /** Reason if exceeded; undefined otherwise. */
  reason: string | undefined;
}

const DEFAULT_CONFIG: StepBudgetConfig = {
  maxSteps: 1000,
};

export class StepBudget {
  private readonly config: StepBudgetConfig;
  private stepCount: number = 0;

  constructor(config?: Partial<StepBudgetConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };

    if (this.config.maxSteps <= 0) {
      throw new Error('StepBudget: maxSteps must be > 0');
    }
  }

  /**
   * Increment the step counter and check the budget.
   * Returns a BudgetCheckResult.
   */
  increment(amount: number = 1): BudgetCheckResult {
    if (!Number.isInteger(amount)) {
      throw new Error('StepBudget: amount must be an integer');
    }
    if (amount < 0) {
      throw new Error('StepBudget: amount must be non-negative');
    }

    this.stepCount += amount;
    return this.check();
  }

  /** Check the budget without incrementing. */
  check(): BudgetCheckResult {
    const remaining = this.config.maxSteps - this.stepCount;
    const exceeded = this.stepCount > this.config.maxSteps;
    return {
      exceeded,
      stepCount: this.stepCount,
      remainingSteps: Math.max(0, remaining),
      reason: exceeded
        ? `Step budget exceeded: ${this.stepCount} > ${this.config.maxSteps} max steps`
        : undefined,
    };
  }

  /** Reset the step counter. */
  reset(): void {
    this.stepCount = 0;
  }

  /** Current step count. */
  get count(): number {
    return this.stepCount;
  }
}
