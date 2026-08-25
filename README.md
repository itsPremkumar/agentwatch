# AgentWatch

Framework-agnostic AI agent observability + crash recovery layer.

## Quick Start

```bash
npx agentwatch run my-agent.js
```

Any agent script becomes observable with crash recovery and circuit breakers enabled by default.

## Monorepo

| Package | Description |
|---------|-------------|
| `packages/core` | SQLite state machine + checkpoint/restart engine |
| `packages/circuit-breaker` | Infinite loop, cost, step-limit, and timeout guards |
| `packages/sdk/mcp-trace-server` | MCP server exposing trace data as tools |
| `packages/trace` | Causality tracing engine (WHY not just WHAT) |
| `packages/qa` | Integration + e2e test suite |
| `apps/dashboard` | React/Vite observability dashboard |
| `apps/studio` | Agent dev playground with live trace |
| `cli` | `agentwatch run`/`recover`/`cost` CLI |

## License

Apache-2.0
