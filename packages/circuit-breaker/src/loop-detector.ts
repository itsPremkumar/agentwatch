/**
 * LoopDetector — detects infinite loops by tracking the last N tool-call names.
 *
 * The classic "HN 3-line fix": if the last 3 identical tool calls appear
 * in a row, the agent is stuck in a loop and must be interrupted.
 *
 * Reference: "$47K-$50K burned by agents looping 11 days" (Research #2).
 */

export interface LoopDetectorConfig {
  /** Number of consecutive identical calls that trigger a break. Default 3. */
  repetitionThreshold: number;
  /** How many recent call names to retain. Default 10. */
  historySize: number;
}

export interface BreakCondition {
  /** True when a loop is detected and action is required. */
  shouldBreak: boolean;
  /** Human-readable description of the trigger. */
  reason: string;
  /** The repeated tool-call name. */
  toolName: string;
  /** Total consecutive repetitions observed. */
  count: number;
  /** Timestamp when the loop was detected. */
  detectedAt: number;
}

/** Null when no break condition. */
export type BreakConditionResult = BreakCondition | null;

const DEFAULT_CONFIG: LoopDetectorConfig = {
  repetitionThreshold: 3,
  historySize: 10,
};

export class LoopDetector {
  private readonly config: LoopDetectorConfig;
  private readonly history: string[] = [];

  constructor(config?: Partial<LoopDetectorConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    if (this.config.repetitionThreshold < 2) {
      throw new Error(
        'LoopDetector: repetitionThreshold must be >= 2 (need at least 2 to detect a loop)'
      );
    }
    if (this.config.historySize < this.config.repetitionThreshold) {
      throw new Error(
        'LoopDetector: historySize must be >= repetitionThreshold'
      );
    }
  }

  /**
   * Record a tool call and check for loops.
   * Returns a BreakCondition when a loop is detected, null otherwise.
   */
  recordCall(toolName: string, timestamp: number = Date.now()): BreakCondition | null {
    if (!toolName || typeof toolName !== 'string') {
      throw new Error('LoopDetector: toolName must be a non-empty string');
    }

    this.history.push(toolName);

    // Trim history to configured size
    if (this.history.length > this.config.historySize) {
      this.history.shift();
    }

    // Check: are the last N calls all identical?
    const threshold = this.config.repetitionThreshold;
    if (this.history.length < threshold) {
      return null;
    }

    const recent = this.history.slice(-threshold);
    const allSame = recent.every((name) => name === recent[0]);

    if (!allSame) {
      return null;
    }

    // Count total consecutive repetitions of this tool name (looking back
    // through the entire history, not just the threshold window)
    const repeatedName = recent[0]!;
    let count = 0;
    for (let i = this.history.length - 1; i >= 0; i--) {
      if (this.history[i] === repeatedName) {
        count++;
      } else {
        break;
      }
    }

    return {
      shouldBreak: true,
      reason: `Infinite loop detected: "${repeatedName}" called ${count} consecutive times (threshold: ${threshold})`,
      toolName: repeatedName,
      count,
      detectedAt: timestamp,
    };
  }

  /** Returns a copy of the current history. */
  getHistory(): readonly string[] {
    return [...this.history];
  }

  /** Clears all recorded calls. */
  reset(): void {
    this.history.length = 0;
  }

  /** Number of calls currently in the history buffer. */
  get historyLength(): number {
    return this.history.length;
  }
}
