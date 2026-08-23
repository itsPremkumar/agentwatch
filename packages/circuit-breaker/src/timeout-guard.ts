/**
 * TimeoutGuard — enforces a maximum execution time on tool calls.
 *
 * Uses an AbortSignal-based approach for clean cancellation.
 * Default timeout: 30 seconds per tool call.
 *
 * Research #2 context: unbounded tool calls can hang for hours,
 * burning budget without visible progress.
 */

export interface TimeoutGuardConfig {
  /** Timeout in milliseconds. Default 30_000 (30s). */
  timeoutMs: number;
}

export interface TimeoutResult {
  /** True if the operation timed out. */
  timedOut: boolean;
  /** The error if one occurred (timeout or otherwise). */
  error: Error | undefined;
  /** Elapsed time in ms. */
  elapsed: number;
}

const DEFAULT_CONFIG: TimeoutGuardConfig = {
  timeoutMs: 30_000,
};

export class TimeoutGuard {
  private readonly config: TimeoutGuardConfig;
  private readonly controller: AbortController;

  constructor(config?: Partial<TimeoutGuardConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };

    if (this.config.timeoutMs <= 0) {
      throw new Error('TimeoutGuard: timeoutMs must be > 0');
    }

    this.controller = new AbortController();
    this.startTimer();
  }

  private timer: NodeJS.Timeout | undefined;

  private startTimer(): void {
    this.timer = setTimeout(() => {
      this.controller.abort();
    }, this.config.timeoutMs);
    // Prevent the timer from keeping Node.js alive
    if (this.timer.unref) {
      this.timer.unref();
    }
  }

  /** The AbortSignal to pass to the operation being guarded. */
  get signal(): AbortSignal {
    return this.controller.signal;
  }

  /** True if the timeout has fired. */
  get timedOut(): boolean {
    return this.controller.signal.aborted;
  }

  /**
   * Clear the timeout timer. Call when the operation completes
   * successfully to avoid spurious aborts.
   */
  clearTimeout(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }
  }

  /**
   * Run an async operation with the timeout guard.
   * Resolves with a TimeoutResult.
   */
  async run<T>(operation: (signal: AbortSignal) => Promise<T>): Promise<T | TimeoutResult> {
    const start = Date.now();

    const timeoutPromise = new Promise<never>((_, reject) => {
      if (this.controller.signal.aborted) {
        reject(new Error('Operation timed out'));
        return;
      }
      this.controller.signal.addEventListener(
        'abort',
        () => {
          reject(new Error(`Operation timed out after ${this.config.timeoutMs}ms`));
        },
        { once: true }
      );
    });

    try {
      const result = await Promise.race([
        operation(this.controller.signal),
        timeoutPromise,
      ]);
      this.clearTimeout();
      return result;
    } catch (error) {
      this.clearTimeout();
      const elapsed = Date.now() - start;
      const err = error instanceof Error ? error : new Error(String(error));
      return {
        timedOut: err.message.includes('timed out'),
        error: err,
        elapsed,
      };
    }
  }

  /** Cancel the timeout early (e.g. on shutdown). */
  abort(): void {
    this.controller.abort();
    this.clearTimeout();
  }

  /** Disposes of the controller and timer. */
  dispose(): void {
    this.clearTimeout();
    this.controller.abort();
  }
}
