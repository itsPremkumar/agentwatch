# AgentWatch Fleet Observability Pipeline

## Overview

AgentWatch is a comprehensive observability pipeline for monitoring AI agent fleets. It provides real-time health monitoring, performance metrics, cost tracking, distributed tracing, and alerting for distributed AI agent deployments.

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    AgentWatch Pipeline                       │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │ Fleet Health │  │  Performance │  │  Cost        │      │
│  │ Monitor      │  │  Metrics     │  │  Tracker     │      │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘      │
│         │                 │                  │              │
│         ▼                 ▼                  ▼              │
│  ┌─────────────────────────────────────────────────┐       │
│  │           Prometheus Metrics Exporter            │       │
│  └─────────────────────┬───────────────────────────┘       │
│                        │                                    │
│         ┌──────────────┼──────────────┐                    │
│         ▼              ▼              ▼                    │
│  ┌────────────┐  ┌──────────┐  ┌──────────────┐          │
│  │ Grafana    │  │ Alert    │  │ Report       │          │
│  │ Dashboard  │  │ Manager  │  │ Generator    │          │
│  └────────────┘  └──────────┘  └──────────────┘          │
│                                                             │
│  ┌─────────────────────────────────────────────────┐       │
│  │     OpenTelemetry Integration (Tracing)          │       │
│  └─────────────────────────────────────────────────┘       │
└─────────────────────────────────────────────────────────────┘
```

## Modules

### 1. Fleet Health Monitor
- Agent heartbeat tracking with configurable timeout
- Status aggregation (healthy, degraded, unhealthy, offline)
- Anomaly detection using standard deviation thresholds
- Historical heartbeat storage

### 2. Performance Metrics Collector
- Per-agent, per-task-type metrics
- Latency percentiles (p50, p95, p99)
- Throughput calculation (tasks/minute)
- Error rate tracking

### 3. Cost Tracker
- Token usage tracking with configurable cost rates
- Compute cost calculation
- Budget management with warning and critical thresholds
- Top spender identification

### 4. Grafana Dashboard
- Real-time fleet visualization
- Pre-configured panels for health, latency, errors, throughput, cost
- Alert threshold visualization
- JSON export for Grafana provisioning

### 5. OpenTelemetry Integration
- Distributed tracing across agent-to-agent calls
- Span hierarchy with parent-child relationships
- Error tracking per span
- Trace summary statistics

### 6. Prometheus Metrics Exporter
- Custom metrics in Prometheus exposition format
- Counter, gauge, and histogram metric types
- Label-based metric dimensions
- Fleet-wide aggregation

### 7. Alert Manager
- Configurable alerting rules with comparisons (gt, lt, gte, lte, eq)
- Duration-based alerting (pending → firing)
- Severity levels (info, warning, critical)
- Alert lifecycle management

### 8. Report Generator
- Daily fleet health reports
- Weekly reports with trend analysis
- Automated recommendations
- Human-readable text formatting

## Quick Start

```python
from agentwatch import (
    FleetHealthMonitor,
    PerformanceMetricsCollector,
    CostTracker,
    GrafanaDashboard,
    OpenTelemetryIntegration,
    PrometheusMetricsExporter,
    AlertManager,
    ReportGenerator,
)

# Initialize modules
health = FleetHealthMonitor(heartbeat_timeout_seconds=60)
metrics = PerformanceMetricsCollector(window_minutes=60)
costs = CostTracker(token_cost_per_1k=0.002)
alerts = AlertManager()

# Record agent heartbeat
from datetime import datetime
health.record_heartbeat(HeartbeatRecord(
    agent_id="agent-1",
    timestamp=datetime.utcnow(),
    status=AgentStatus.HEALTHY,
    latency_ms=150.0,
))

# Record task metrics
metrics.record_task(TaskMetric(
    agent_id="agent-1",
    task_id="task-001",
    task_type="classification",
    status=TaskStatus.SUCCESS,
    latency_ms=150.0,
    timestamp=datetime.utcnow(),
))

# Track costs
costs.set_budget("agent-1", "production", 100.0)
costs.record_cost("agent-1", "production", tokens_used=5000)

# Generate dashboard
dashboard = GrafanaDashboard.create_default_dashboard()
dashboard.save_to_file("grafana/dashboards/fleet.json")
```

## Docker Deployment

```bash
docker-compose up -d
```

This starts:
- AgentWatch API on port 8080
- Prometheus on port 9090
- Grafana on port 3000

## Configuration

### Prometheus
Configure scrape targets in `prometheus.yml`:
```yaml
scrape_configs:
  - job_name: 'agentwatch'
    static_configs:
      - targets: ['agentwatch:8080']
```

### Grafana
Dashboards are provisioned from `grafana/dashboards/`. Datasource is auto-configured via `grafana/provisioning/`.

### Alert Rules
```python
alerts.add_rule(AlertRule(
    name="high_latency",
    description="Fleet latency exceeds threshold",
    metric_name="agentwatch_avg_latency_ms",
    threshold=1000.0,
    comparison="gt",
    severity=AlertSeverity.WARNING,
    duration_seconds=300,
))
```

## Testing

```bash
pytest tests/ -v
```

60+ tests covering all modules with edge cases and integration scenarios.

## License

MIT
