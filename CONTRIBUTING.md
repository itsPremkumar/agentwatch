# Contributing to AgentWatch

## Development Setup

```bash
# Clone the repo
git clone https://github.com/itsPremkumar/agentwatch.git
cd agentwatch

# Install pnpm (if not already installed)
npm install -g pnpm

# Install dependencies
pnpm install

# Build all packages
pnpm build

# Run the test suite with coverage
pnpm test:coverage

# Development mode (watch)
pnpm dev
```

## Monorepo Layout

```
agentwatch/
├── packages/
│   ├── core/                    # SQLite state machine + checkpoint engine
│   ├── circuit-breaker/         # Loop/dead/spent/timeout guards
│   ├── trace/                   # CausalityTracer, TraceGraph
│   ├── sdk/                     # Framework adapter interfaces
│   │   └── mcp-trace-server/    # MCP server exposing trace data
│   ├── qa/                      # Integration + e2e tests
├── apps/
│   ├── dashboard/               # React observability dashboard
│   └── studio/                  # Agent dev playground
├── cli/                         # agentwatch CLI
├── docs/                        # Architecture and reference docs
├── .github/                     # CI/CD workflows
├── .changeset/                  # Release management
├── package.json                 # pnpm workspace root
├── pnpm-workspace.yaml
├── tsconfig.json
└── vitest.config.ts
```

## Development Workflow

1. Create a feature branch from `main`
2. Make your changes in the appropriate package
3. Add a changeset describing the change
4. Ensure all CI gates pass (lint → typecheck → test → 90% coverage)
5. Open a PR against `main`

## Release Process

Releases are automated via changesets + GitHub Actions. When a PR is merged to `main`:

1. `changeset version` bumps affected packages and updates CHANGELOGs
2. `changeset publish` publishes to npm
3. A GitHub Release is created with the changelog
4. The dashboard is deployed to production (Vercel)

## Code of Conduct

Be respectful, constructive, and collaborative. See [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md).
