"""Performance Metrics Collector — latency, throughput, error rates per agent per task."""

from __future__ import annotations

import statistics
from dataclasses import dataclass, field
from datetime import datetime
from enum import Enum
from typing import Any


class TaskStatus(str, Enum):
    """Status of a task execution."""

    SUCCESS = "success"
    FAILURE = "failure"
    TIMEOUT = "timeout"
    CANCELLED = "cancelled"


@dataclass
class TaskMetric:
    """Single task execution metric."""

    agent_id: str
    task_id: str
    task_type: str
    status: TaskStatus
    latency_ms: float
    timestamp: datetime
    tokens_used: int = 0
    error_type: str | None = None
    metadata: dict[str, Any] = field(default_factory=dict)


@dataclass
class AgentPerformance:
    """Aggregated performance metrics for an agent."""

    agent_id: str
    total_tasks: int
    success_count: int
    failure_count: int
    timeout_count: int
    cancelled_count: int
    avg_latency_ms: float
    p50_latency_ms: float
    p95_latency_ms: float
    p99_latency_ms: float
    throughput_per_minute: float
    error_rate: float
    task_types: dict[str, int]


class PerformanceMetricsCollector:
    """Collects and aggregates performance metrics per agent and task type."""

    def __init__(self, window_minutes: int = 60):
        self.window_minutes = window_minutes
        self._metrics: list[TaskMetric] = []

    def record_task(self, metric: TaskMetric) -> None:
        """Record a task execution metric."""
        self._metrics.append(metric)

    def get_agent_performance(
        self, agent_id: str, now: datetime | None = None
    ) -> AgentPerformance:
        """Compute aggregated performance for a specific agent."""
        now = now or datetime.utcnow()
        cutoff = now - __import__("datetime").timedelta(minutes=self.window_minutes)
        agent_metrics = [
            m for m in self._metrics
            if m.agent_id == agent_id and m.timestamp >= cutoff
        ]

        if not agent_metrics:
            return AgentPerformance(
                agent_id=agent_id,
                total_tasks=0,
                success_count=0,
                failure_count=0,
                timeout_count=0,
                cancelled_count=0,
                avg_latency_ms=0.0,
                p50_latency_ms=0.0,
                p95_latency_ms=0.0,
                p99_latency_ms=0.0,
                throughput_per_minute=0.0,
                error_rate=0.0,
                task_types={},
            )

        latencies = sorted(m.latency_ms for m in agent_metrics)
        total = len(agent_metrics)
        successes = sum(1 for m in agent_metrics if m.status == TaskStatus.SUCCESS)
        failures = sum(1 for m in agent_metrics if m.status == TaskStatus.FAILURE)
        timeouts = sum(1 for m in agent_metrics if m.status == TaskStatus.TIMEOUT)
        cancelled = sum(1 for m in agent_metrics if m.status == TaskStatus.CANCELLED)

        task_types: dict[str, int] = {}
        for m in agent_metrics:
            task_types[m.task_type] = task_types.get(m.task_type, 0) + 1

        throughput = total / self.window_minutes if self.window_minutes > 0 else 0.0
        error_rate = (failures + timeouts) / total if total > 0 else 0.0

        return AgentPerformance(
            agent_id=agent_id,
            total_tasks=total,
            success_count=successes,
            failure_count=failures,
            timeout_count=timeouts,
            cancelled_count=cancelled,
            avg_latency_ms=statistics.mean(latencies),
            p50_latency_ms=self._percentile(latencies, 50),
            p95_latency_ms=self._percentile(latencies, 95),
            p99_latency_ms=self._percentile(latencies, 99),
            throughput_per_minute=throughput,
            error_rate=error_rate,
            task_types=task_types,
        )

    def get_fleet_performance(self, now: datetime | None = None) -> dict[str, AgentPerformance]:
        """Get performance metrics for all agents."""
        agent_ids = {m.agent_id for m in self._metrics}
        return {aid: self.get_agent_performance(aid, now) for aid in agent_ids}

    def get_task_type_breakdown(
        self, now: datetime | None = None
    ) -> dict[str, dict[str, Any]]:
        """Get breakdown by task type across all agents."""
        now = now or datetime.utcnow()
        cutoff = now - __import__("datetime").timedelta(minutes=self.window_minutes)
        filtered = [m for m in self._metrics if m.timestamp >= cutoff]

        breakdown: dict[str, dict[str, Any]] = {}
        for m in filtered:
            if m.task_type not in breakdown:
                breakdown[m.task_type] = {
                    "count": 0,
                    "success": 0,
                    "failure": 0,
                    "latencies": [],
                }
            entry = breakdown[m.task_type]
            entry["count"] += 1
            entry["latencies"].append(m.latency_ms)
            if m.status == TaskStatus.SUCCESS:
                entry["success"] += 1
            else:
                entry["failure"] += 1

        result: dict[str, Any] = {}
        for task_type, data in breakdown.items():
            result[task_type] = {
                "count": data["count"],
                "success_rate": data["success"] / data["count"] if data["count"] > 0 else 0.0,
                "avg_latency_ms": statistics.mean(data["latencies"]) if data["latencies"] else 0.0,
                "p95_latency_ms": self._percentile(sorted(data["latencies"]), 95) if data["latencies"] else 0.0,
            }
        return result

    def get_metrics(self) -> list[TaskMetric]:
        """Return all stored metrics."""
        return list(self._metrics)

    @staticmethod
    def _percentile(sorted_data: list[float], percentile: int) -> float:
        """Calculate a percentile from sorted data."""
        if not sorted_data:
            return 0.0
        n = len(sorted_data)
        k = (percentile / 100) * (n - 1)
        f = int(k)
        c = f + 1
        if c >= n:
            return sorted_data[-1]
        d = k - f
        return sorted_data[f] + d * (sorted_data[c] - sorted_data[f])
