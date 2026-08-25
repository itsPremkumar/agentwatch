# @agentwatch/core

SQLite state machine + checkpoint/restart engine — the foundation of the AgentWatch observability platform.

When an agent crashes (OOM, timeout, host failure), all in-context progress vanishes. `packages/core` provides a framework-agnostic solution: a finite-state machine per agent run backed by SQLite persistence, so any agent can checkpoint its state and resume from where it left off.

## Quick Start

```ts
import { AgentWatch } from '@agentwatch/core';

const watch = new AgentWatch({
  dbPath: './agentwatch.db',
  autoCheckpointSteps: 10, // checkpoint every 10 steps
});

const run = await watch.start({ agentName: 'my-agent' });
// ... run emits events: AgentStepEvent, ToolCallStartedEvent, etc.
await watch.checkpoint(run.runId, { todos: [], context: {} });
// on restart:
const recovered = await watch.recover(run.runId);
```

## State Machine

```
CREATED → RUNNING → CHECKPOINTED → RECOVERED → COMPLETED | FAILED
```

| Transition  | Method                       | Description                                    |
| ----------- | ---------------------------- | ---------------------------------------------- |
| `start`     | `stateMachine.start()`       | CREATED → RUNNING                              |
| `checkpoint`| `stateMachine.checkpoint()`  | RUNNING → CHECKPOINTED                         |
| `recover`   | `stateMachine.recover()`     | CHECKPOINTED → RECOVERED                       |
| `complete`  | `stateMachine.complete()`      | RUNNING|RECOVERED → COMPLETED                          |
| `fail`      | `stateMachine.fail()`          | \* → FAILED                                  |

Invalid transitions throw `StateTransitionError`.

## Events

- `CheckpointCreatedEvent` — emitted after each checkpoint write
- `RecoveryResumedEvent` — emitted when an agent resumes from a checkpoint
- `AgentStepEvent` — emitted on each agent step / tool call boundary
- `ToolCallStartedEvent` / `ToolCallCompletedEvent` — tool call lifecycle

## SQLite Schema

| Table              | Purpose                                  |
| ------------------ | ---------------------------------------- |
| `todos`            | pending steps awaiting execution       |
| `agent_log`        | event log (JSON blob per row, indexed by `timestamp` + `run_id`) |
| `wave_checkpoints` | serialized agent state at each checkpoint|

Each `run_id` is a UUIDv7 (time-ordered, sortable). Recovery reads the last checkpoint and replays `agent_log` events to reconstruct state.

## License

Apache-2.0
