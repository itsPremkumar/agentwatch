"""Tests for Alert Manager."""

import pytest
from datetime import datetime
from agentwatch.alert_manager import (
    AlertManager,
    AlertRule,
    Alert,
    AlertSeverity,
    AlertState,
)


class TestAlertRule:
    def test_create_rule(self):
        rule = AlertRule(
            name="high_latency",
            description="Latency too high",
            metric_name="latency_ms",
            threshold=1000.0,
            comparison="gt",
            severity=AlertSeverity.WARNING,
        )
        assert rule.name == "high_latency"
        assert rule.threshold == 1000.0


class TestAlertManager:
    def test_add_rule(self):
        manager = AlertManager()
        rule = AlertRule(
            name="test-rule",
            description="Test",
            metric_name="test_metric",
            threshold=100.0,
            comparison="gt",
            severity=AlertSeverity.WARNING,
        )
        manager.add_rule(rule)
        assert manager.get_rule("test-rule") is not None

    def test_remove_rule(self):
        manager = AlertManager()
        rule = AlertRule(
            name="test-rule",
            description="Test",
            metric_name="test_metric",
            threshold=100.0,
            comparison="gt",
            severity=AlertSeverity.WARNING,
        )
        manager.add_rule(rule)
        assert manager.remove_rule("test-rule") is True
        assert manager.get_rule("test-rule") is None

    def test_remove_nonexistent_rule(self):
        manager = AlertManager()
        assert manager.remove_rule("nonexistent") is False

    def test_list_rules(self):
        manager = AlertManager()
        for i in range(3):
            manager.add_rule(AlertRule(
                name=f"rule-{i}",
                description=f"Rule {i}",
                metric_name="test",
                threshold=float(i),
                comparison="gt",
                severity=AlertSeverity.WARNING,
            ))
        assert len(manager.list_rules()) == 3

    def test_evaluate_triggers_alert(self):
        manager = AlertManager()
        manager.add_rule(AlertRule(
            name="high_latency",
            description="Latency too high",
            metric_name="latency_ms",
            threshold=1000.0,
            comparison="gt",
            severity=AlertSeverity.WARNING,
        ))
        alerts = manager.evaluate("latency_ms", 1500.0)
        assert len(alerts) == 1
        assert alerts[0].state == AlertState.FIRING

    def test_evaluate_no_trigger(self):
        manager = AlertManager()
        manager.add_rule(AlertRule(
            name="high_latency",
            description="Latency too high",
            metric_name="latency_ms",
            threshold=1000.0,
            comparison="gt",
            severity=AlertSeverity.WARNING,
        ))
        alerts = manager.evaluate("latency_ms", 500.0)
        assert len(alerts) == 0

    def test_evaluate_lt_comparison(self):
        manager = AlertManager()
        manager.add_rule(AlertRule(
            name="low_health",
            description="Health too low",
            metric_name="healthy_count",
            threshold=5.0,
            comparison="lt",
            severity=AlertSeverity.CRITICAL,
        ))
        alerts = manager.evaluate("healthy_count", 3.0)
        assert len(alerts) == 1

    def test_evaluate_eq_comparison(self):
        manager = AlertManager()
        manager.add_rule(AlertRule(
            name="exact_match",
            description="Exact match",
            metric_name="status",
            threshold=0.0,
            comparison="eq",
            severity=AlertSeverity.INFO,
        ))
        alerts = manager.evaluate("status", 0.0)
        assert len(alerts) == 1

    def test_evaluate_with_duration(self):
        manager = AlertManager()
        manager.add_rule(AlertRule(
            name="delayed_alert",
            description="Delayed",
            metric_name="metric",
            threshold=100.0,
            comparison="gt",
            severity=AlertSeverity.WARNING,
            duration_seconds=60,
        ))
        now = datetime.utcnow()
        # First evaluation - should be pending
        alerts = manager.evaluate("metric", 150.0, now)
        assert len(alerts) == 1
        assert alerts[0].state == AlertState.PENDING

    def test_get_active_alerts(self):
        manager = AlertManager()
        manager.add_rule(AlertRule(
            name="test",
            description="Test",
            metric_name="metric",
            threshold=100.0,
            comparison="gt",
            severity=AlertSeverity.WARNING,
        ))
        manager.evaluate("metric", 150.0)
        active = manager.get_active_alerts()
        assert len(active) == 1

    def test_get_active_alerts_by_severity(self):
        manager = AlertManager()
        manager.add_rule(AlertRule(
            name="critical",
            description="Critical",
            metric_name="metric",
            threshold=100.0,
            comparison="gt",
            severity=AlertSeverity.CRITICAL,
        ))
        manager.evaluate("metric", 150.0)
        critical = manager.get_active_alerts(AlertSeverity.CRITICAL)
        assert len(critical) == 1

    def test_get_alert_history(self):
        manager = AlertManager()
        manager.add_rule(AlertRule(
            name="test",
            description="Test",
            metric_name="metric",
            threshold=100.0,
            comparison="gt",
            severity=AlertSeverity.WARNING,
        ))
        manager.evaluate("metric", 150.0)
        history = manager.get_alert_history("test")
        assert len(history) >= 1

    def test_clear_resolved(self):
        manager = AlertManager()
        manager.add_rule(AlertRule(
            name="test",
            description="Test",
            metric_name="metric",
            threshold=100.0,
            comparison="gt",
            severity=AlertSeverity.WARNING,
        ))
        manager.evaluate("metric", 150.0)
        manager.evaluate("metric", 50.0)  # Resolve
        removed = manager.clear_resolved()
        assert removed >= 1

    def test_get_summary(self):
        manager = AlertManager()
        manager.add_rule(AlertRule(
            name="test",
            description="Test",
            metric_name="metric",
            threshold=100.0,
            comparison="gt",
            severity=AlertSeverity.WARNING,
        ))
        manager.evaluate("metric", 150.0)
        summary = manager.get_summary()
        assert summary["total_rules"] == 1
        assert summary["firing"] == 1
