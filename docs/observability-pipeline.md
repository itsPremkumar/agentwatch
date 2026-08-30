# AgentWatch Observability Pipeline

## Table of Contents

1. [Introduction](#introduction)
2. [Architecture Overview](#architecture-overview)
3. [Installation](#installation)
4. [Configuration](#configuration)
5. [Modules](#modules)
6. [Deployment](#deployment)
7. [Alerting](#alerting)
8. [Dashboard](#dashboard)
9. [API Reference](#api-reference)
10. [Troubleshooting](#troubleshooting)

## Introduction

AgentWatch is a production-grade observability pipeline designed specifically for AI agent fleets. It provides comprehensive monitoring, metrics collection, distributed tracing, cost management, and alerting for distributed AI agent deployments.

### Key Features

- **Real-time fleet health monitoring** with heartbeat tracking
- **Performance metrics** with percentile calculations
- **Cost tracking** with budget management
- **Distributed tracing** via OpenTelemetry
- **Prometheus metrics** for integration with existing infrastructure
- **Grafana dashboards** for visualization
- **Configurable alerting** with severity levels
- **Automated reporting** with trend analysis

## Architecture Overview

The pipeline follows a modular architecture where each component can be used independently or as part of the full system:

```
Agents → Fleet Health Monitor → Prometheus Exporter → Grafana
                     ↓
         Performance Metrics → Alert Manager
                     ↓
            Cost Tracker → Report Generator
                     ↓
     OpenTelemetry Traces → Trace Storage
```

## Installation

### Requirements

- Python 3.11+
- Docker & Docker Compose (for full deployment)
- Prometheus (optional, for metrics storage)
- Grafana (optional, for visualization)

### pip

```bash
pip install agentwatch
```

### From Source

```bash
git clone https://github.com/itsPremkumar/agentwatch.git
cd agentwatch
pip install -e ".[dev]"
```

## Configuration

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `AGENTWATCH_HEARTBEAT_TIMEOUT` | 60 | Heartbeat timeout in seconds |
| `AGENTWATCH_TOKEN_COST_PER_1K` | 0.002 | Cost per 1K tokens |
| `AGENTWATCH_COMPUTE_COST_PER_SEC` | 0.0001 | Cost per compute second |
| `AGENTWATCH_BUDGET_WARNING` | 0.7 | Budget warning threshold |
| `AGENTWATCH_BUDGET_CRITICAL` | 0.9 | Budget critical threshold |
| `AGENTWATCH_WINDOW_MINUTES` | 60 | Metrics window in minutes |

## Modules

### Fleet Health Monitor

Tracks agent health through heartbeat monitoring:

```python
from agentwatch import FleetHealthMonitor, HeartbeatRecord, AgentStatus

monitor = FleetHealthMonitor(heartbeat_timeout_seconds=60)
monitor.record_heartbeat(HeartbeatRecord(
    agent_id="agent-1",
    timestamp=datetime.utcnow(),
    status=AgentStatus.HEALTHY,
    latency_ms=150.0,
))
report = monitor.aggregate_health()
```

### Performance Metrics Collector

Collects and aggregates task performance:

```python
from agentwatch import PerformanceMetricsCollector, TaskMetric, TaskStatus

collector = PerformanceMetricsCollector(window_minutes=60)
collector.record_task(TaskMetric(
    agent_id="agent-1",
    task_id="task-001",
    task_type="classification",
    status=TaskStatus.SUCCESS,
    latency_ms=150.0,
    timestamp=datetime.utcnow(),
))
perf = collector.get_agent_performance("agent-1")
```

### Cost Tracker

Manages token usage and compute costs:

```python
from agentwatch import CostTracker

tracker = CostTracker()
tracker.set_budget("agent-1", "production", 100.0)
tracker.record_cost("agent-1", "production", tokens_used=5000)
summary = tracker.get_agent_summary("agent-1")
```

### Grafana Dashboard

Generates visualization dashboards:

```python
from agentwatch import GrafanaDashboard

dashboard = GrafanaDashboard.create_default_dashboard()
dashboard.save_to_file("dashboards/fleet.json")
```

### OpenTelemetry Integration

Distributed tracing for agent calls:

```python
from agentwatch import OpenTelemetryIntegration

otel = OpenTelemetryIntegration()
root = otel.start_trace("agent-call", agent_id="agent-1")
child = otel.start_span(root.trace_id, "sub-call", root.span_id)
otel.end_span(child.span_id)
otel.end_trace(root.trace_id)
```

### Prometheus Metrics Exporter

Exports metrics for Prometheus scraping:

```python
from agentwatch import PrometheusMetricsExporter

exporter = PrometheusMetricsExporter()
exporter.counter("requests_total", {"agent_id": "agent-1"}, 1.0)
exporter.gauge("cpu_usage", {"agent_id": "agent-1"}, 75.0)
output = exporter.render()
```

### Alert Manager

Configurable alerting rules:

```python
from agentwatch import AlertManager, AlertRule, AlertSeverity

manager = AlertManager()
manager.add_rule(AlertRule(
    name="high_latency",
    description="Latency exceeds threshold",
    metric_name="latency_ms",
    threshold=1000.0,
    comparison="gt",
    severity=AlertSeverity.WARNING,
))
alerts = manager.evaluate("latency_ms", 1500.0)
```

### Report Generator

Automated fleet health reports:

```python
from agentwatch import ReportGenerator

gen = ReportGenerator()
daily = gen.generate_daily_report(
    date="2024-01-15",
    health_data={"total_agents": 10, "healthy_agents": 9},
    performance_data={"total_tasks": 1000, "success_count": 950, "error_count": 50},
    cost_data={"total_tokens": 50000, "total_cost_usd": 2.5},
)
print(gen.format_report_text(daily))
```

## Deployment

### Docker Compose

```bash
docker-compose up -d
```

Services:
- `agentwatch`: Main API (port 8080)
- `prometheus`: Metrics storage (port 9090)
- `grafana`: Visualization (port 3000)

### Kubernetes

```bash
kubectl apply -f k8s/
```

## Alerting

### Rule Configuration

Alerts support multiple comparison operators:
- `gt`: Greater than
- `lt`: Less than
- `gte`: Greater than or equal
- `lte`: Less than or equal
- `eq`: Equal

### Duration-Based Alerting

Rules can require a condition to persist before firing:

```python
AlertRule(
    name="sustained_high_latency",
    duration_seconds=300,  # Must be high for 5 minutes
    ...
)
```

### Severity Levels

- **INFO**: Informational, no action required
- **WARNING**: Attention needed, potential issue
- **CRITICAL**: Immediate action required

## Dashboard

The default Grafana dashboard includes:
- Fleet health status (stat panel)
- Average latency over time (graph)
- Error rate gauge
- Throughput (tasks/min)
- Total token usage
- Cost per hour
- Top agents by latency table
- Offline agents count

## API Reference

See module docstrings for full API reference. All modules include type hints and comprehensive documentation.

## Troubleshooting

### Common Issues

**Agents showing as offline**: Check heartbeat timeout configuration and network connectivity.

**High memory usage**: Reduce `max_history` in FleetHealthMonitor or `window_minutes` in PerformanceMetricsCollector.

**Missing metrics in Grafana**: Verify Prometheus scrape configuration and metric names match.

**Alerts not firing**: Check rule metric names match exporter output and comparison operators are correct.
