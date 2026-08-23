# AgentWatch

Framework-agnostic AI agent observability + crash recovery layer.

Instrument any agent with `npx taskwatch run my-agent.js` and gain real-time
streaming logs, SQLite-backed checkpoint/restart, circuit breakers for infinite
loops and cost overrun, causality tracing, and a live React dashboard.

## Quick Start

```bash
npx taskwatch run ./my-agent.js --budget 0.50 --timeout 30s
```

## Monorepo

| Package | Description |
|---------|-------------|
| `packages/circuit-breaker` | Infinite loop, cost, step-limit, and timeout circuit breakers |
| `apps/dashboard` | React/Vite observability dashboard |
| `cli` | `taskwatch run`/`recover`/`cost` CLI |

## Development

```bash
pnpm install
pnpm -r build      # build all packages
pnpm -r test       # run all tests
pnpm -r typecheck  # type-check all packages
```

## License

Apache-2.0
