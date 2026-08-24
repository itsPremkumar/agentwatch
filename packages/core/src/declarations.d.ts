/**
 * Ambient declaration for the experimental `node:sqlite` built-in.
 * Node 22 exposes it without a flag but @types/node ^20 doesn't ship the types,
 * so we declare the minimal surface we use.
 */
declare module "node:sqlite" {
  export interface StatementSync {
    run(...params: unknown[]): unknown;
    get(...params: unknown[]): unknown;
    all(...params: unknown[]): unknown[];
    iterate?(...params: unknown[]): IterableIterator<unknown>;
  }
  export class DatabaseSync {
    constructor(filename: string, options?: Record<string, unknown>);
    prepare(sql: string): StatementSync;
    exec(sql: string): DatabaseSync;
    close(): void;
    pragma?(sql: string, options?: Record<string, unknown>): unknown;
  }
}
