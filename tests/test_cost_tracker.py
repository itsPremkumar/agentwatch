"""Tests for Cost Tracker."""

import pytest
from datetime import datetime
from agentwatch.cost_tracker import (
    CostTracker,
    CostRecord,
    BudgetAlert,
    AlertSeverity,
)


class TestCostTracker:
    def test_set_budget(self):
        tracker = CostTracker()
        tracker.set_budget("agent-1", "deploy-1", 100.0)
        assert tracker.get_budget("agent-1", "deploy-1") == 100.0

    def test_get_budget_none(self):
        tracker = CostTracker()
        assert tracker.get_budget("agent-1", "deploy-1") is None

    def test_record_cost_tokens(self):
        tracker = CostTracker(token_cost_per_1k=0.002)
        record = tracker.record_cost("agent-1", "deploy-1", tokens_used=1000)
        assert record.cost_usd == 0.002
        assert record.tokens_used == 1000

    def test_record_cost_compute(self):
        tracker = CostTracker(compute_cost_per_second=0.0001)
        record = tracker.record_cost("agent-1", "deploy-1", compute_seconds=10.0)
        assert record.cost_usd == pytest.approx(0.001)

    def test_record_cost_combined(self):
        tracker = CostTracker(token_cost_per_1k=0.002, compute_cost_per_second=0.0001)
        record = tracker.record_cost("agent-1", "deploy-1", tokens_used=5000, compute_seconds=60.0)
        expected = 0.01 + 0.006
        assert record.cost_usd == pytest.approx(expected)

    def test_agent_summary(self):
        tracker = CostTracker()
        now = datetime.utcnow()
        for i in range(10):
            tracker.record_cost("agent-1", "deploy-1", tokens_used=1000, timestamp=now)
        summary = tracker.get_agent_summary("agent-1", days=1, now=now)
        assert summary.total_tokens == 10000
        assert summary.entity_type == "agent"

    def test_deployment_summary(self):
        tracker = CostTracker()
        now = datetime.utcnow()
        for i in range(5):
            tracker.record_cost("agent-1", "deploy-1", tokens_used=2000, timestamp=now)
        summary = tracker.get_deployment_summary("deploy-1", days=1, now=now)
        assert summary.total_tokens == 10000
        assert summary.entity_type == "deployment"

    def test_budget_alert_warning(self):
        tracker = CostTracker(token_cost_per_1k=1.0)
        tracker.set_budget("agent-1", "deploy-1", 10.0)
        tracker.record_cost("agent-1", "deploy-1", tokens_used=8000)
        alerts = tracker.get_alerts()
        assert len(alerts) >= 1
        assert any(a.severity == AlertSeverity.WARNING for a in alerts)

    def test_budget_alert_critical(self):
        tracker = CostTracker(token_cost_per_1k=1.0)
        tracker.set_budget("agent-1", "deploy-1", 10.0)
        tracker.record_cost("agent-1", "deploy-1", tokens_used=15000)
        alerts = tracker.get_alerts()
        assert any(a.severity == AlertSeverity.CRITICAL for a in alerts)

    def test_alert_filtered_by_severity(self):
        tracker = CostTracker(token_cost_per_1k=1.0)
        tracker.set_budget("agent-1", "deploy-1", 10.0)
        # Record enough to trigger both warning (70%) and critical (90%)
        tracker.record_cost("agent-1", "deploy-1", tokens_used=8000)
        tracker.record_cost("agent-1", "deploy-1", tokens_used=7000)
        critical = tracker.get_alerts(AlertSeverity.CRITICAL)
        # Critical should be triggered (total 15000 tokens = $15 > 90% of $10)
        assert len(critical) >= 1

    def test_total_spend(self):
        tracker = CostTracker(token_cost_per_1k=1.0)
        now = datetime.utcnow()
        tracker.record_cost("agent-1", "deploy-1", tokens_used=1000, timestamp=now)
        tracker.record_cost("agent-2", "deploy-2", tokens_used=2000, timestamp=now)
        assert tracker.get_total_spend(days=1, now=now) == pytest.approx(3.0)

    def test_top_spenders(self):
        tracker = CostTracker(token_cost_per_1k=1.0)
        now = datetime.utcnow()
        tracker.record_cost("agent-1", "deploy-1", tokens_used=5000, timestamp=now)
        tracker.record_cost("agent-2", "deploy-2", tokens_used=3000, timestamp=now)
        tracker.record_cost("agent-3", "deploy-3", tokens_used=1000, timestamp=now)
        top = tracker.get_top_spenders(n=2, days=1, now=now)
        assert len(top) == 2
        assert top[0][0] == "agent-1"
        assert top[0][1] == pytest.approx(5.0)

    def test_budget_utilization(self):
        tracker = CostTracker(token_cost_per_1k=1.0)
        tracker.set_budget("agent-1", "deploy-1", 10.0)
        now = datetime.utcnow()
        tracker.record_cost("agent-1", "deploy-1", tokens_used=5000, timestamp=now)
        summary = tracker.get_agent_summary("agent-1", days=1, now=now)
        assert summary.budget_utilization == pytest.approx(0.5)

    def test_budget_remaining(self):
        tracker = CostTracker(token_cost_per_1k=1.0)
        tracker.set_budget("agent-1", "deploy-1", 10.0)
        now = datetime.utcnow()
        tracker.record_cost("agent-1", "deploy-1", tokens_used=3000, timestamp=now)
        summary = tracker.get_agent_summary("agent-1", days=1, now=now)
        assert summary.budget_remaining == pytest.approx(7.0)
