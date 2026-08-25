# AgentWatch — Framework-Agnostic Agent Observability + Crash Recovery

## Vision

A drop-in observability + crash recovery layer for any AI agent framework. Instrument any agent with `npx agentwatch run <script>` and gain:
- **Real-time streaming logs** via SSE/WebSocket
- **SQLite-backed checkpoint/restart** that survives OOM, timeout, host failure
- **Circuit breakers** for infinite loops, cost budget, step limits, timeouts
- **Causality tracing** — WHY the agent made a decision, not just WHAT it did
- **MCP exposure** of trace data to any compliant client

## Problems Solved (Research Cross-Cutting)

| Research | Problem | AgentWatch Solution |
|----------|---------|---------------------|
| #1 | No crash recovery/checkpointing | SQLite state machine + CheckpointManager |
| #3 | 71% don't trust production agents | Real-time SSE logs + causality traces |
| #6 | $5-8/request cost burn (no visibility WHY) | CostCircuitBreaker + token tracking |
| #9 | Hallucinated tool calls (40% failure) | CausalityTracer decision capture |

## Monorepo Structure

```
agentwatch/
├── packages/
│   ├── core/                 # SQLite state machine + checkpoint engine
│   ├── circuit-breaker/      # LoopDetector, CostCircuitBreaker, StepBudget, TimeoutGuard
│   ├── sdk/
│   │   └── mcp-trace-server/ # MCP server exposing trace data as tools
│   ├── trace/                # CausalityTracer, DecisionTraceEvent, TraceGraph
│   └── qa/                   # Integration + e2e test suite
├── apps/
│   ├── dashboard/            # React/Vite observability dashboard
│   └── studio/               # Agent dev playground with live trace
├── cli/                      # `agentwatch run`/`recover`/`cost` CLI
├── docs/
│   └── architecture.md       # This file
├── package.json              # pnpm workspace root
├── pnpm-workspace.yaml
└── README.md
```

## State Machine (packages/core)

```
CREATED → RUNNING → CHECKPOINTED → RECOVERED → COMPLETED | FAILED
```

- `todos` table: pending steps awaiting execution
- `agent_log` table: event log (JSON blob per row, indexed by timestamp + run_id)
- `wave_checkpoints` table: serialized agent state at each checkpoint
- `run_id` = UUIDv7. Recovery reads last checkpoint + replays events to reconstruct state.

## Component Interfaces

### core → circuit-breaker
- `AgentStateMachine` emits step events that `LoopDetector` consumes
- `CostCircuitBreaker` reads token+price data from `agent_log`

### core → trace
- `CausalityTracer` subscribes to `agent_log` events
- `TraceGraph` built from `DecisionTraceEvent` records in SQLite

### core → stream
- SSE/WebSocket broadcasts `agent_log` rows in real-time
- State transitions (running/checkpointed/recovered/completed/failed) emitted as events

### sdk/mcp-trace-server → all
- Exposes `agentwatch.query_traces`, `agentwatch.recover_point`, `agentwatch.costs`, `agentwatch.alerts`

### cli → core
- `agentwatch run` spawns child process, injects checkpoint hooks into step loop
- `agentwatch recover` loads last checkpoint, resumes agent state

## Adapter Design (packages/sdk)

Adapters wrap existing frameworks — no framework replacement required.
- LangGraph: hooks into `graph.stream()` / `graph.invoke()`
- CrewAI: wraps `Crew.kickoff()`
- OpenAI Agents SDK: wraps `Runner.run()`
- AutoGen: wraps `runtime.call()`
- Generic: `wrapAgent(executeStep, opts)` for any custom loop

## Key Design Decisions

- **Language**: TypeScript (matches TaskForge, zero-friction for team)
- **Persistence**: SQLite (proven copilot-cli#2132 pattern)
- **State model**: FSM per agent run (created → running → checkpointed → recovered OR completed/failed)
- **Integration**: Adapters wrap existing frameworks (no replacement)
- **Push target**: `itsPremkumar/agentwatch` on GitHub
- **Package manager**: pnpm workspaces (matches oss-company-infra CI pattern, commit 931f0d9)
- **UUID**: v7 (sequential, time-ordered for efficient SQLite indexing)

## Child Task Assignments

| Task ID | Assignee | Component |
|---------|----------|-----------|
| t_5981fbc9 | @agent-builder | packages/core |
| t_e6dfd05e | @fullstack-dev | circuit-breaker + dashboard + CLI |
| t_94b4d1ae | @mcp-specialist | MCP trace server + causality tracing |
| t_eda6a6af | @research-analyst | Framework adapter validation matrix |
| t_3ce2e4bd | @qa-lead | QA + integration test suite |
| t_713c91c9 | @devops-engineer | Repo init + CI/CD |

## Acceptance Criteria

All 6 components built + tested + pushed to GitHub. Integration example showing an existing agent (inbox-triage-agent) instrumented with 1-line change.

## Evaluation / Success Metrics

- Git push to `itsPremkumar/agentwatch` returns HTTP 200
- All CI gates pass (lint → typecheck → test → 85% coverage)
- Integration test: inbox-triage-agent crash recovery preserves 90%+ of progress
- Circuit-breaker test suite: infinite loop, cost overrun, timeout all trigger correctly
- MCP trace server: all 4 tools return schema-compliant responses
- Dashboard: real-time SSE streaming of agent logs verified
