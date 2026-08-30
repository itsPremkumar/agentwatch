"""Tests for Fleet Health Monitor."""

import pytest
from datetime import datetime, timedelta
from agentwatch.fleet_health_monitor import (
    FleetHealthMonitor,
    HeartbeatRecord,
    AgentStatus,
    HealthReport,
)


class TestHeartbeatRecord:
    def test_create_heartbeat(self):
        record = HeartbeatRecord(
            agent_id="agent-1",
            timestamp=datetime.utcnow(),
            status=AgentStatus.HEALTHY,
        )
        assert record.agent_id == "agent-1"
        assert record.status == AgentStatus.HEALTHY

    def test_heartbeat_defaults(self):
        record = HeartbeatRecord(
            agent_id="agent-1",
            timestamp=datetime.utcnow(),
            status=AgentStatus.HEALTHY,
        )
        assert record.latency_ms == 0.0
        assert record.cpu_percent == 0.0
        assert record.memory_percent == 0.0
        assert record.active_tasks == 0
        assert record.metadata == {}


class TestFleetHealthMonitor:
    def test_record_heartbeat(self):
        monitor = FleetHealthMonitor()
        record = HeartbeatRecord(
            agent_id="agent-1",
            timestamp=datetime.utcnow(),
            status=AgentStatus.HEALTHY,
        )
        monitor.record_heartbeat(record)
        assert "agent-1" in monitor.get_all_agent_ids()

    def test_get_agent_status_healthy(self):
        monitor = FleetHealthMonitor()
        record = HeartbeatRecord(
            agent_id="agent-1",
            timestamp=datetime.utcnow(),
            status=AgentStatus.HEALTHY,
        )
        monitor.record_heartbeat(record)
        assert monitor.get_agent_status("agent-1") == AgentStatus.HEALTHY

    def test_get_agent_status_unknown(self):
        monitor = FleetHealthMonitor()
        assert monitor.get_agent_status("nonexistent") == AgentStatus.UNKNOWN

    def test_get_agent_status_offline(self):
        monitor = FleetHealthMonitor(heartbeat_timeout_seconds=10)
        old_time = datetime.utcnow() - timedelta(seconds=20)
        record = HeartbeatRecord(
            agent_id="agent-1",
            timestamp=old_time,
            status=AgentStatus.HEALTHY,
        )
        monitor.record_heartbeat(record)
        assert monitor.get_agent_status("agent-1") == AgentStatus.OFFLINE

    def test_get_agent_status_degraded(self):
        monitor = FleetHealthMonitor()
        record = HeartbeatRecord(
            agent_id="agent-1",
            timestamp=datetime.utcnow(),
            status=AgentStatus.DEGRADED,
        )
        monitor.record_heartbeat(record)
        assert monitor.get_agent_status("agent-1") == AgentStatus.DEGRADED

    def test_get_agent_status_unhealthy(self):
        monitor = FleetHealthMonitor()
        record = HeartbeatRecord(
            agent_id="agent-1",
            timestamp=datetime.utcnow(),
            status=AgentStatus.UNHEALTHY,
        )
        monitor.record_heartbeat(record)
        assert monitor.get_agent_status("agent-1") == AgentStatus.UNHEALTHY

    def test_aggregate_health_empty(self):
        monitor = FleetHealthMonitor()
        report = monitor.aggregate_health()
        assert report.total_agents == 0
        assert report.healthy == 0

    def test_aggregate_health_multiple_agents(self):
        monitor = FleetHealthMonitor()
        for i in range(3):
            record = HeartbeatRecord(
                agent_id=f"agent-{i}",
                timestamp=datetime.utcnow(),
                status=AgentStatus.HEALTHY,
                latency_ms=100.0 + i * 50,
                cpu_percent=50.0,
                memory_percent=60.0,
                active_tasks=i,
            )
            monitor.record_heartbeat(record)

        report = monitor.aggregate_health()
        assert report.total_agents == 3
        assert report.healthy == 3
        assert report.avg_latency_ms == 150.0
        assert report.avg_cpu_percent == 50.0
        assert report.active_tasks_total == 3

    def test_detect_anomalies_latency(self):
        monitor = FleetHealthMonitor(anomaly_std_threshold=1.5)
        now = datetime.utcnow()
        for i in range(10):
            record = HeartbeatRecord(
                agent_id=f"agent-{i}",
                timestamp=now,
                status=AgentStatus.HEALTHY,
                latency_ms=100.0,
            )
            monitor.record_heartbeat(record)

        # One anomalous agent
        monitor.record_heartbeat(HeartbeatRecord(
            agent_id="anomaly-agent",
            timestamp=now,
            status=AgentStatus.HEALTHY,
            latency_ms=10000.0,
        ))

        report = monitor.aggregate_health(now)
        assert len(report.anomalies) >= 1

    def test_get_heartbeat_history(self):
        monitor = FleetHealthMonitor()
        now = datetime.utcnow()
        for i in range(5):
            monitor.record_heartbeat(HeartbeatRecord(
                agent_id="agent-1",
                timestamp=now,
                status=AgentStatus.HEALTHY,
            ))
        history = monitor.get_heartbeat_history("agent-1")
        assert len(history) == 5

    def test_get_heartbeat_history_filtered(self):
        monitor = FleetHealthMonitor()
        now = datetime.utcnow()
        monitor.record_heartbeat(HeartbeatRecord(
            agent_id="agent-1", timestamp=now, status=AgentStatus.HEALTHY
        ))
        monitor.record_heartbeat(HeartbeatRecord(
            agent_id="agent-2", timestamp=now, status=AgentStatus.HEALTHY
        ))
        history = monitor.get_heartbeat_history("agent-1")
        assert len(history) == 1
        assert history[0].agent_id == "agent-1"

    def test_remove_agent(self):
        monitor = FleetHealthMonitor()
        monitor.record_heartbeat(HeartbeatRecord(
            agent_id="agent-1", timestamp=datetime.utcnow(), status=AgentStatus.HEALTHY
        ))
        assert monitor.remove_agent("agent-1") is True
        assert "agent-1" not in monitor.get_all_agent_ids()

    def test_remove_nonexistent_agent(self):
        monitor = FleetHealthMonitor()
        assert monitor.remove_agent("nonexistent") is False

    def test_get_offline_agents(self):
        monitor = FleetHealthMonitor(heartbeat_timeout_seconds=10)
        old_time = datetime.utcnow() - timedelta(seconds=20)
        monitor.record_heartbeat(HeartbeatRecord(
            agent_id="offline-agent", timestamp=old_time, status=AgentStatus.HEALTHY
        ))
        monitor.record_heartbeat(HeartbeatRecord(
            agent_id="online-agent", timestamp=datetime.utcnow(), status=AgentStatus.HEALTHY
        ))
        offline = monitor.get_offline_agents()
        assert "offline-agent" in offline
        assert "online-agent" not in offline

    def test_history_trimmed_to_max(self):
        monitor = FleetHealthMonitor(max_history=5)
        now = datetime.utcnow()
        for i in range(10):
            monitor.record_heartbeat(HeartbeatRecord(
                agent_id="agent-1", timestamp=now, status=AgentStatus.HEALTHY
            ))
        assert len(monitor._history) == 5

    def test_health_report_timestamp(self):
        monitor = FleetHealthMonitor()
        report = monitor.aggregate_health()
        assert isinstance(report.timestamp, datetime)
