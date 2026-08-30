"""Fleet Health Monitor — agent heartbeat tracking, status aggregation, anomaly detection."""

from __future__ import annotations

import statistics
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from enum import Enum
from typing import Any


class AgentStatus(str, Enum):
    """Status of an agent in the fleet."""

    HEALTHY = "healthy"
    DEGRADED = "degraded"
    UNHEALTHY = "unhealthy"
    OFFLINE = "offline"
    UNKNOWN = "unknown"


@dataclass
class HeartbeatRecord:
    """Single heartbeat from an agent."""

    agent_id: str
    timestamp: datetime
    status: AgentStatus
    latency_ms: float = 0.0
    cpu_percent: float = 0.0
    memory_percent: float = 0.0
    active_tasks: int = 0
    metadata: dict[str, Any] = field(default_factory=dict)


@dataclass
class HealthReport:
    """Aggregated health report for the fleet."""

    total_agents: int
    healthy: int
    degraded: int
    unhealthy: int
    offline: int
    unknown: int
    avg_latency_ms: float
    avg_cpu_percent: float
    avg_memory_percent: float
    active_tasks_total: int
    anomalies: list[dict[str, Any]]
    timestamp: datetime = field(default_factory=datetime.utcnow)


class FleetHealthMonitor:
    """Monitors agent fleet health through heartbeat tracking and anomaly detection."""

    def __init__(
        self,
        heartbeat_timeout_seconds: int = 60,
        anomaly_std_threshold: float = 2.0,
        max_history: int = 1000,
    ):
        self.heartbeat_timeout_seconds = heartbeat_timeout_seconds
        self.anomaly_std_threshold = anomaly_std_threshold
        self.max_history = max_history
        self._heartbeats: dict[str, HeartbeatRecord] = {}
        self._history: list[HeartbeatRecord] = []

    def record_heartbeat(self, record: HeartbeatRecord) -> None:
        """Record a heartbeat from an agent."""
        self._heartbeats[record.agent_id] = record
        self._history.append(record)
        if len(self._history) > self.max_history:
            self._history = self._history[-self.max_history :]

    def get_agent_status(self, agent_id: str, now: datetime | None = None) -> AgentStatus:
        """Determine the status of a specific agent based on its latest heartbeat."""
        now = now or datetime.utcnow()
        record = self._heartbeats.get(agent_id)
        if record is None:
            return AgentStatus.UNKNOWN

        elapsed = (now - record.timestamp).total_seconds()
        if elapsed > self.heartbeat_timeout_seconds:
            return AgentStatus.OFFLINE

        if record.status == AgentStatus.UNHEALTHY:
            return AgentStatus.UNHEALTHY
        if record.status == AgentStatus.DEGRADED:
            return AgentStatus.DEGRADED
        return AgentStatus.HEALTHY

    def get_all_agent_ids(self) -> list[str]:
        """Return all known agent IDs."""
        return list(self._heartbeats.keys())

    def aggregate_health(self, now: datetime | None = None) -> HealthReport:
        """Aggregate health across all known agents."""
        now = now or datetime.utcnow()
        total = len(self._heartbeats)
        healthy = 0
        degraded = 0
        unhealthy = 0
        offline = 0
        unknown = 0
        latencies: list[float] = []
        cpus: list[float] = []
        memories: list[float] = []
        active_tasks_total = 0

        for agent_id, record in self._heartbeats.items():
            status = self.get_agent_status(agent_id, now)
            if status == AgentStatus.HEALTHY:
                healthy += 1
            elif status == AgentStatus.DEGRADED:
                degraded += 1
            elif status == AgentStatus.UNHEALTHY:
                unhealthy += 1
            elif status == AgentStatus.OFFLINE:
                offline += 1
            else:
                unknown += 1

            if status != AgentStatus.OFFLINE:
                latencies.append(record.latency_ms)
                cpus.append(record.cpu_percent)
                memories.append(record.memory_percent)
                active_tasks_total += record.active_tasks

        anomalies = self._detect_anomalies()

        return HealthReport(
            total_agents=total,
            healthy=healthy,
            degraded=degraded,
            unhealthy=unhealthy,
            offline=offline,
            unknown=unknown,
            avg_latency_ms=statistics.mean(latencies) if latencies else 0.0,
            avg_cpu_percent=statistics.mean(cpus) if cpus else 0.0,
            avg_memory_percent=statistics.mean(memories) if memories else 0.0,
            active_tasks_total=active_tasks_total,
            anomalies=anomalies,
        )

    def _detect_anomalies(self) -> list[dict[str, Any]]:
        """Detect anomalous agents using standard deviation thresholds."""
        if len(self._history) < 3:
            return []

        anomalies: list[dict[str, Any]] = []

        # Check for agents with abnormal latency
        latencies = [r.latency_ms for r in self._history]
        if len(latencies) >= 3:
            mean_lat = statistics.mean(latencies)
            std_lat = statistics.stdev(latencies)
            if std_lat > 0:
                for agent_id, record in self._heartbeats.items():
                    if abs(record.latency_ms - mean_lat) > self.anomaly_std_threshold * std_lat:
                        anomalies.append({
                            "agent_id": agent_id,
                            "type": "latency_anomaly",
                            "value": record.latency_ms,
                            "threshold": mean_lat + self.anomaly_std_threshold * std_lat,
                        })

        # Check for agents with abnormal CPU usage
        cpus = [r.cpu_percent for r in self._history]
        if len(cpus) >= 3:
            mean_cpu = statistics.mean(cpus)
            std_cpu = statistics.stdev(cpus)
            if std_cpu > 0:
                for agent_id, record in self._heartbeats.items():
                    if abs(record.cpu_percent - mean_cpu) > self.anomaly_std_threshold * std_cpu:
                        anomalies.append({
                            "agent_id": agent_id,
                            "type": "cpu_anomaly",
                            "value": record.cpu_percent,
                            "threshold": mean_cpu + self.anomaly_std_threshold * std_cpu,
                        })

        return anomalies

    def get_heartbeat_history(self, agent_id: str | None = None) -> list[HeartbeatRecord]:
        """Return heartbeat history, optionally filtered by agent."""
        if agent_id is None:
            return list(self._history)
        return [r for r in self._history if r.agent_id == agent_id]

    def remove_agent(self, agent_id: str) -> bool:
        """Remove an agent from tracking. Returns True if agent existed."""
        if agent_id in self._heartbeats:
            del self._heartbeats[agent_id]
            self._history = [r for r in self._history if r.agent_id != agent_id]
            return True
        return False

    def get_offline_agents(self, now: datetime | None = None) -> list[str]:
        """Return list of agent IDs that are currently offline."""
        now = now or datetime.utcnow()
        return [
            agent_id
            for agent_id in self._heartbeats
            if self.get_agent_status(agent_id, now) == AgentStatus.OFFLINE
        ]
