"""Tests for Performance Metrics Collector."""

import pytest
from datetime import datetime
from agentwatch.performance_metrics_collector import (
    PerformanceMetricsCollector,
    TaskMetric,
    TaskStatus,
)


class TestTaskMetric:
    def test_create_metric(self):
        metric = TaskMetric(
            agent_id="agent-1",
            task_id="task-1",
            task_type="classification",
            status=TaskStatus.SUCCESS,
            latency_ms=150.0,
            timestamp=datetime.utcnow(),
        )
        assert metric.agent_id == "agent-1"
        assert metric.status == TaskStatus.SUCCESS

    def test_metric_defaults(self):
        metric = TaskMetric(
            agent_id="agent-1",
            task_id="task-1",
            task_type="classification",
            status=TaskStatus.SUCCESS,
            latency_ms=150.0,
            timestamp=datetime.utcnow(),
        )
        assert metric.tokens_used == 0
        assert metric.error_type is None


class TestPerformanceMetricsCollector:
    def test_record_task(self):
        collector = PerformanceMetricsCollector()
        metric = TaskMetric(
            agent_id="agent-1",
            task_id="task-1",
            task_type="classification",
            status=TaskStatus.SUCCESS,
            latency_ms=150.0,
            timestamp=datetime.utcnow(),
        )
        collector.record_task(metric)
        assert len(collector.get_metrics()) == 1

    def test_agent_performance_empty(self):
        collector = PerformanceMetricsCollector()
        perf = collector.get_agent_performance("agent-1")
        assert perf.total_tasks == 0
        assert perf.success_count == 0

    def test_agent_performance_with_data(self):
        collector = PerformanceMetricsCollector()
        now = datetime.utcnow()
        for i in range(10):
            collector.record_task(TaskMetric(
                agent_id="agent-1",
                task_id=f"task-{i}",
                task_type="classification",
                status=TaskStatus.SUCCESS if i < 8 else TaskStatus.FAILURE,
                latency_ms=100.0 + i * 10,
                timestamp=now,
            ))
        perf = collector.get_agent_performance("agent-1", now)
        assert perf.total_tasks == 10
        assert perf.success_count == 8
        assert perf.failure_count == 2
        assert perf.error_rate == 0.2
        assert perf.avg_latency_ms == 145.0

    def test_agent_performance_p95(self):
        collector = PerformanceMetricsCollector()
        now = datetime.utcnow()
        latencies = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100]
        for i, lat in enumerate(latencies):
            collector.record_task(TaskMetric(
                agent_id="agent-1",
                task_id=f"task-{i}",
                task_type="classification",
                status=TaskStatus.SUCCESS,
                latency_ms=float(lat),
                timestamp=now,
            ))
        perf = collector.get_agent_performance("agent-1", now)
        assert perf.p95_latency_ms >= 95.0

    def test_agent_performance_throughput(self):
        collector = PerformanceMetricsCollector(window_minutes=60)
        now = datetime.utcnow()
        for i in range(60):
            collector.record_task(TaskMetric(
                agent_id="agent-1",
                task_id=f"task-{i}",
                task_type="classification",
                status=TaskStatus.SUCCESS,
                latency_ms=100.0,
                timestamp=now,
            ))
        perf = collector.get_agent_performance("agent-1", now)
        assert perf.throughput_per_minute == 1.0

    def test_fleet_performance(self):
        collector = PerformanceMetricsCollector()
        now = datetime.utcnow()
        for agent_id in ["agent-1", "agent-2"]:
            for i in range(5):
                collector.record_task(TaskMetric(
                    agent_id=agent_id,
                    task_id=f"task-{i}",
                    task_type="classification",
                    status=TaskStatus.SUCCESS,
                    latency_ms=100.0,
                    timestamp=now,
                ))
        fleet = collector.get_fleet_performance(now)
        assert len(fleet) == 2
        assert fleet["agent-1"].total_tasks == 5

    def test_task_type_breakdown(self):
        collector = PerformanceMetricsCollector()
        now = datetime.utcnow()
        for i in range(5):
            collector.record_task(TaskMetric(
                agent_id="agent-1",
                task_id=f"task-{i}",
                task_type="classification",
                status=TaskStatus.SUCCESS,
                latency_ms=100.0,
                timestamp=now,
            ))
        for i in range(3):
            collector.record_task(TaskMetric(
                agent_id="agent-1",
                task_id=f"task-gen-{i}",
                task_type="generation",
                status=TaskStatus.SUCCESS,
                latency_ms=200.0,
                timestamp=now,
            ))
        breakdown = collector.get_task_type_breakdown(now)
        assert len(breakdown) == 2
        assert breakdown["classification"]["count"] == 5
        assert breakdown["generation"]["count"] == 3
        assert breakdown["classification"]["avg_latency_ms"] == 100.0

    def test_task_types_in_performance(self):
        collector = PerformanceMetricsCollector()
        now = datetime.utcnow()
        collector.record_task(TaskMetric(
            agent_id="agent-1",
            task_id="task-1",
            task_type="classification",
            status=TaskStatus.SUCCESS,
            latency_ms=100.0,
            timestamp=now,
        ))
        perf = collector.get_agent_performance("agent-1", now)
        assert "classification" in perf.task_types

    def test_percentile_empty(self):
        from agentwatch.performance_metrics_collector import PerformanceMetricsCollector
        assert PerformanceMetricsCollector._percentile([], 50) == 0.0

    def test_percentile_median(self):
        from agentwatch.performance_metrics_collector import PerformanceMetricsCollector
        assert PerformanceMetricsCollector._percentile([1, 2, 3, 4, 5], 50) == 3.0
