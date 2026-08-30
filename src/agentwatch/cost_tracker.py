"""Cost Tracker — token usage, compute costs, budget alerts per agent per deployment."""

from __future__ import annotations

import statistics
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from enum import Enum
from typing import Any


class AlertSeverity(str, Enum):
    """Severity of a cost alert."""

    INFO = "info"
    WARNING = "warning"
    CRITICAL = "critical"


@dataclass
class CostRecord:
    """Single cost tracking record."""

    agent_id: str
    deployment_id: str
    tokens_used: int = 0
    compute_seconds: float = 0.0
    cost_usd: float = 0.0
    timestamp: datetime = field(default_factory=datetime.utcnow)
    metadata: dict[str, Any] = field(default_factory=dict)


@dataclass
class BudgetAlert:
    """Budget alert triggered when thresholds are exceeded."""

    agent_id: str
    deployment_id: str
    severity: AlertSeverity
    message: str
    current_spend: float
    budget_limit: float
    timestamp: datetime = field(default_factory=datetime.utcnow)


@dataclass
class CostSummary:
    """Aggregated cost summary for an agent or deployment."""

    entity_id: str
    entity_type: str  # "agent" or "deployment"
    total_tokens: int
    total_compute_seconds: float
    total_cost_usd: float
    avg_daily_cost: float
    budget_remaining: float
    budget_utilization: float  # 0.0 to 1.0+
    alerts: list[BudgetAlert]


class CostTracker:
    """Tracks token usage, compute costs, and budget alerts for agents and deployments."""

    def __init__(
        self,
        token_cost_per_1k: float = 0.002,
        compute_cost_per_second: float = 0.0001,
        budget_warning_threshold: float = 0.7,
        budget_critical_threshold: float = 0.9,
    ):
        self.token_cost_per_1k = token_cost_per_1k
        self.compute_cost_per_second = compute_cost_per_second
        self.budget_warning_threshold = budget_warning_threshold
        self.budget_critical_threshold = budget_critical_threshold
        self._records: list[CostRecord] = []
        self._budgets: dict[tuple[str, str], float] = {}  # (agent_id, deployment_id) -> limit
        self._alerts: list[BudgetAlert] = []

    def set_budget(self, agent_id: str, deployment_id: str, limit_usd: float) -> None:
        """Set a budget limit for an agent in a deployment."""
        self._budgets[(agent_id, deployment_id)] = limit_usd

    def get_budget(self, agent_id: str, deployment_id: str) -> float | None:
        """Get the budget limit for an agent in a deployment."""
        return self._budgets.get((agent_id, deployment_id))

    def record_cost(
        self,
        agent_id: str,
        deployment_id: str,
        tokens_used: int = 0,
        compute_seconds: float = 0.0,
        timestamp: datetime | None = None,
        metadata: dict[str, Any] | None = None,
    ) -> CostRecord:
        """Record a cost entry and return the record."""
        cost = (tokens_used / 1000) * self.token_cost_per_1k + compute_seconds * self.compute_cost_per_second
        record = CostRecord(
            agent_id=agent_id,
            deployment_id=deployment_id,
            tokens_used=tokens_used,
            compute_seconds=compute_seconds,
            cost_usd=cost,
            timestamp=timestamp or datetime.utcnow(),
            metadata=metadata or {},
        )
        self._records.append(record)
        self._check_budget(record)
        return record

    def get_agent_summary(
        self, agent_id: str, days: int = 30, now: datetime | None = None
    ) -> CostSummary:
        """Get cost summary for an agent."""
        now = now or datetime.utcnow()
        cutoff = now - timedelta(days=days)
        records = [r for r in self._records if r.agent_id == agent_id and r.timestamp >= cutoff]

        total_tokens = sum(r.tokens_used for r in records)
        total_compute = sum(r.compute_seconds for r in records)
        total_cost = sum(r.cost_usd for r in records)
        avg_daily = total_cost / days if days > 0 else 0.0

        # Aggregate budget across all deployments for this agent
        budget_total = 0.0
        for (aid, _), limit in self._budgets.items():
            if aid == agent_id:
                budget_total += limit

        budget_remaining = budget_total - total_cost
        utilization = total_cost / budget_total if budget_total > 0 else 0.0

        agent_alerts = [a for a in self._alerts if a.agent_id == agent_id]

        return CostSummary(
            entity_id=agent_id,
            entity_type="agent",
            total_tokens=total_tokens,
            total_compute_seconds=total_compute,
            total_cost_usd=total_cost,
            avg_daily_cost=avg_daily,
            budget_remaining=budget_remaining,
            budget_utilization=utilization,
            alerts=agent_alerts,
        )

    def get_deployment_summary(
        self, deployment_id: str, days: int = 30, now: datetime | None = None
    ) -> CostSummary:
        """Get cost summary for a deployment."""
        now = now or datetime.utcnow()
        cutoff = now - timedelta(days=days)
        records = [r for r in self._records if r.deployment_id == deployment_id and r.timestamp >= cutoff]

        total_tokens = sum(r.tokens_used for r in records)
        total_compute = sum(r.compute_seconds for r in records)
        total_cost = sum(r.cost_usd for r in records)
        avg_daily = total_cost / days if days > 0 else 0.0

        budget_total = 0.0
        for (aid, did), limit in self._budgets.items():
            if did == deployment_id:
                budget_total += limit

        budget_remaining = budget_total - total_cost
        utilization = total_cost / budget_total if budget_total > 0 else 0.0

        dep_alerts = [a for a in self._alerts if a.deployment_id == deployment_id]

        return CostSummary(
            entity_id=deployment_id,
            entity_type="deployment",
            total_tokens=total_tokens,
            total_compute_seconds=total_compute,
            total_cost_usd=total_cost,
            avg_daily_cost=avg_daily,
            budget_remaining=budget_remaining,
            budget_utilization=utilization,
            alerts=dep_alerts,
        )

    def get_total_spend(self, days: int = 30, now: datetime | None = None) -> float:
        """Get total spend across all agents."""
        now = now or datetime.utcnow()
        cutoff = now - timedelta(days=days)
        return sum(r.cost_usd for r in self._records if r.timestamp >= cutoff)

    def get_alerts(self, severity: AlertSeverity | None = None) -> list[BudgetAlert]:
        """Get all alerts, optionally filtered by severity."""
        if severity is None:
            return list(self._alerts)
        return [a for a in self._alerts if a.severity == severity]

    def get_top_spenders(self, n: int = 10, days: int = 30, now: datetime | None = None) -> list[tuple[str, float]]:
        """Get top N agents by spend."""
        now = now or datetime.utcnow()
        cutoff = now - timedelta(days=days)
        spend: dict[str, float] = {}
        for r in self._records:
            if r.timestamp >= cutoff:
                spend[r.agent_id] = spend.get(r.agent_id, 0.0) + r.cost_usd
        sorted_spend = sorted(spend.items(), key=lambda x: x[1], reverse=True)
        return sorted_spend[:n]

    def _check_budget(self, record: CostRecord) -> None:
        """Check if a record triggers a budget alert."""
        budget = self._budgets.get((record.agent_id, record.deployment_id))
        if budget is None or budget <= 0:
            return

        # Calculate total spend for this agent/deployment
        total = sum(
            r.cost_usd
            for r in self._records
            if r.agent_id == record.agent_id and r.deployment_id == record.deployment_id
        )

        utilization = total / budget
        if utilization >= self.budget_critical_threshold:
            self._alerts.append(BudgetAlert(
                agent_id=record.agent_id,
                deployment_id=record.deployment_id,
                severity=AlertSeverity.CRITICAL,
                message=f"Budget {utilization:.1%} consumed (${total:.2f} / ${budget:.2f})",
                current_spend=total,
                budget_limit=budget,
            ))
        elif utilization >= self.budget_warning_threshold:
            self._alerts.append(BudgetAlert(
                agent_id=record.agent_id,
                deployment_id=record.deployment_id,
                severity=AlertSeverity.WARNING,
                message=f"Budget {utilization:.1%} consumed (${total:.2f} / ${budget:.2f})",
                current_spend=total,
                budget_limit=budget,
            ))
