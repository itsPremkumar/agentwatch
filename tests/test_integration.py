"""Integration tests for AgentWatch pipeline."""

import pytest
from datetime import datetime, timedelta
from agentwatch import (
    FleetHealthMonitor,
    PerformanceMetricsCollector,
    CostTracker,
    GrafanaDashboard,
    OpenTelemetryIntegration,
    PrometheusMetricsExporter,
    AlertManager,
    ReportGenerator,
    HeartbeatRecord,
    AgentStatus,
    TaskMetric,
    TaskStatus,
    AlertRule,
    AlertSeverity,
)


class TestFullPipeline:
    """Integration test: full pipeline from heartbeat to alert."""

    def test_heartbeat_to_prometheus(self):
        health = FleetHealthMonitor()
        exporter = PrometheusMetricsExporter()

        now = datetime.utcnow()
        for i in range(5):
            health.record_heartbeat(HeartbeatRecord(
                agent_id=f"agent-{i}",
                timestamp=now,
                status=AgentStatus.HEALTHY,
                latency_ms=100.0 + i * 10,
            ))

        report = health.aggregate_health(now)
        exporter.gauge("fleet_healthy_agents", {}, float(report.healthy))
        exporter.gauge("avg_latency_ms", {}, report.avg_latency_ms)

        output = exporter.render()
        assert "agentwatch_fleet_healthy_agents" in output
        assert "agentwatch_avg_latency_ms" in output

    def test_performance_to_alert(self):
        metrics = PerformanceMetricsCollector()
        alerts = AlertManager()

        alerts.add_rule(AlertRule(
            name="high_error_rate",
            description="Error rate too high",
            metric_name="error_rate",
            threshold=0.1,
            comparison="gt",
            severity=AlertSeverity.CRITICAL,
        ))

        now = datetime.utcnow()
        for i in range(20):
            metrics.record_task(TaskMetric(
                agent_id="agent-1",
                task_id=f"task-{i}",
                task_type="classification",
                status=TaskStatus.SUCCESS if i < 17 else TaskStatus.FAILURE,
                latency_ms=100.0,
                timestamp=now,
            ))

        perf = metrics.get_agent_performance("agent-1", now)
        triggered = alerts.evaluate("error_rate", perf.error_rate)
        assert len(triggered) >= 1

    def test_cost_to_report(self):
        costs = CostTracker()
        gen = ReportGenerator()

        now = datetime.utcnow()
        costs.record_cost("agent-1", "deploy-1", tokens_used=10000, timestamp=now)
        costs.record_cost("agent-2", "deploy-1", tokens_used=5000, timestamp=now)

        summary = costs.get_deployment_summary("deploy-1", days=1, now=now)
        report = gen.generate_daily_report(
            date=now.strftime("%Y-%m-%d"),
            health_data={"total_agents": 2, "healthy_agents": 2},
            performance_data={
                "total_tasks": 100,
                "success_count": 95,
                "error_count": 5,
                "avg_latency_ms": 150.0,
                "p95_latency_ms": 300.0,
            },
            cost_data={"total_tokens": summary.total_tokens, "total_cost_usd": summary.total_cost_usd},
        )
        assert report.total_tokens == 15000

    def test_otel_to_grafana(self):
        from agentwatch.grafana_dashboard import DashboardPanel
        otel = OpenTelemetryIntegration()
        dashboard = GrafanaDashboard()

        root = otel.start_trace("agent-call", agent_id="agent-1")
        child = otel.start_span(root.trace_id, "sub-call", root.span_id, agent_id="agent-2")
        otel.end_span(child.span_id)
        otel.end_trace(root.trace_id)

        summary = otel.get_trace_summary()
        dashboard.add_panel(DashboardPanel(
            title="Total Traces",
            panel_type="stat",
            targets=[{"expr": "agentwatch_total_traces"}],
        ))

        result = dashboard.generate_dashboard()
        assert result["dashboard"]["uid"] == "agentwatch-fleet"

    def test_full_pipeline_end_to_end(self):
        health = FleetHealthMonitor()
        metrics = PerformanceMetricsCollector()
        costs = CostTracker()
        alerts = AlertManager()
        exporter = PrometheusMetricsExporter()
        otel = OpenTelemetryIntegration()
        gen = ReportGenerator()

        now = datetime.utcnow()

        # Simulate fleet activity
        for i in range(5):
            health.record_heartbeat(HeartbeatRecord(
                agent_id=f"agent-{i}",
                timestamp=now,
                status=AgentStatus.HEALTHY,
                latency_ms=100.0,
            ))

            for j in range(10):
                metrics.record_task(TaskMetric(
                    agent_id=f"agent-{i}",
                    task_id=f"task-{j}",
                    task_type="classification",
                    status=TaskStatus.SUCCESS,
                    latency_ms=100.0,
                    timestamp=now,
                ))

            costs.record_cost(f"agent-{i}", "deploy-1", tokens_used=5000, timestamp=now)

        # Trace a call
        root = otel.start_trace("orchestration", agent_id="agent-0")
        child = otel.start_span(root.trace_id, "agent-1-task", root.span_id, agent_id="agent-1")
        otel.end_span(child.span_id)
        otel.end_trace(root.trace_id)

        # Export metrics
        report = health.aggregate_health(now)
        exporter.gauge("healthy_agents", {}, float(report.healthy))
        exporter.gauge("offline_agents", {}, float(report.offline))

        # Check alerts
        alerts.add_rule(AlertRule(
            name="any_offline",
            description="Agents are offline",
            metric_name="offline_agents",
            threshold=0.0,
            comparison="gt",
            severity=AlertSeverity.CRITICAL,
        ))
        triggered = alerts.evaluate("offline_agents", float(report.offline))

        # Generate report
        cost_summary = costs.get_deployment_summary("deploy-1", days=1, now=now)
        daily = gen.generate_daily_report(
            date=now.strftime("%Y-%m-%d"),
            health_data={"total_agents": 5, "healthy_agents": report.healthy},
            performance_data={
                "total_tasks": 50,
                "success_count": 50,
                "error_count": 0,
                "avg_latency_ms": 100.0,
                "p95_latency_ms": 100.0,
            },
            cost_data={"total_tokens": cost_summary.total_tokens, "total_cost_usd": cost_summary.total_cost_usd},
        )

        assert report.healthy == 5
        assert len(triggered) == 0
        assert daily.total_tasks == 50
        assert daily.total_tokens == 25000


class TestDashboardPanel:
    def test_create_panel(self):
        from agentwatch.grafana_dashboard import DashboardPanel
        panel = DashboardPanel(title="Test", panel_type="stat", targets=[])
        assert panel.title == "Test"
