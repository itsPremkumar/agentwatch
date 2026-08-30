"""Alert Manager — configurable alerting rules for fleet degradation, cost spikes, SLA breaches."""

from __future__ import annotations

import operator
from dataclasses import dataclass, field
from datetime import datetime
from enum import Enum
from typing import Any, Callable


class AlertState(str, Enum):
    """State of an alert."""

    INACTIVE = "inactive"
    PENDING = "pending"
    FIRING = "firing"
    RESOLVED = "resolved"


class AlertSeverity(str, Enum):
    """Severity of an alert."""

    INFO = "info"
    WARNING = "warning"
    CRITICAL = "critical"


@dataclass
class AlertRule:
    """A configurable alerting rule."""

    name: str
    description: str
    metric_name: str
    threshold: float
    comparison: str  # "gt", "lt", "gte", "lte", "eq"
    severity: AlertSeverity
    duration_seconds: int = 0
    labels: dict[str, str] = field(default_factory=dict)
    annotations: dict[str, str] = field(default_factory=dict)


@dataclass
class Alert:
    """An instance of a triggered alert."""

    rule_name: str
    severity: AlertSeverity
    state: AlertState
    message: str
    value: float
    threshold: float
    started_at: datetime
    resolved_at: datetime | None = None
    labels: dict[str, str] = field(default_factory=dict)


class AlertManager:
    """Manages configurable alerting rules and alert lifecycle."""

    _COMPARATORS: dict[str, Callable[[float, float], bool]] = {
        "gt": operator.gt,
        "lt": operator.lt,
        "gte": operator.ge,
        "lte": operator.le,
        "eq": operator.eq,
    }

    def __init__(self):
        self._rules: dict[str, AlertRule] = {}
        self._alerts: list[Alert] = []
        self._pending: dict[str, datetime] = {}  # rule_name -> first trigger time

    def add_rule(self, rule: AlertRule) -> None:
        """Add an alerting rule."""
        self._rules[rule.name] = rule

    def remove_rule(self, name: str) -> bool:
        """Remove a rule by name. Returns True if removed."""
        if name in self._rules:
            del self._rules[name]
            return True
        return False

    def get_rule(self, name: str) -> AlertRule | None:
        """Get a rule by name."""
        return self._rules.get(name)

    def list_rules(self) -> list[AlertRule]:
        """List all rules."""
        return list(self._rules.values())

    def evaluate(self, metric_name: str, value: float, now: datetime | None = None) -> list[Alert]:
        """Evaluate all rules matching a metric name."""
        now = now or datetime.utcnow()
        triggered: list[Alert] = []

        for rule in self._rules.values():
            if rule.metric_name != metric_name:
                continue

            comparator = self._COMPARATORS.get(rule.comparison)
            if comparator is None:
                continue

            condition_met = comparator(value, rule.threshold)

            if condition_met:
                if rule.duration_seconds > 0:
                    if rule.name not in self._pending:
                        self._pending[rule.name] = now
                        alert = self._create_or_get_alert(rule, value, now)
                        alert.state = AlertState.PENDING
                        triggered.append(alert)
                    elif (now - self._pending[rule.name]).total_seconds() >= rule.duration_seconds:
                        alert = self._create_or_get_alert(rule, value, now)
                        if alert.state != AlertState.FIRING:
                            alert.state = AlertState.FIRING
                        triggered.append(alert)

                else:
                    alert = self._create_or_get_alert(rule, value, now)
                    alert.state = AlertState.FIRING
                    triggered.append(alert)
            else:
                if rule.name in self._pending:
                    del self._pending[rule.name]
                # Resolve any firing alert for this rule
                for alert in self._alerts:
                    if alert.rule_name == rule.name and alert.state == AlertState.FIRING:
                        alert.state = AlertState.RESOLVED
                        alert.resolved_at = now

        return triggered

    def _create_or_get_alert(self, rule: AlertRule, value: float, now: datetime) -> Alert:
        """Get existing active alert or create a new one."""
        for alert in self._alerts:
            if alert.rule_name == rule.name and alert.state in (AlertState.PENDING, AlertState.FIRING):
                alert.value = value
                return alert

        alert = Alert(
            rule_name=rule.name,
            severity=rule.severity,
            state=AlertState.PENDING,
            message=f"{rule.description} (value={value:.2f}, threshold={rule.threshold:.2f})",
            value=value,
            threshold=rule.threshold,
            started_at=now,
            labels=dict(rule.labels),
        )
        self._alerts.append(alert)
        return alert

    def get_active_alerts(self, severity: AlertSeverity | None = None) -> list[Alert]:
        """Get all firing alerts, optionally filtered by severity."""
        alerts = [a for a in self._alerts if a.state == AlertState.FIRING]
        if severity is not None:
            alerts = [a for a in alerts if a.severity == severity]
        return alerts

    def get_alert_history(self, rule_name: str | None = None) -> list[Alert]:
        """Get alert history, optionally filtered by rule."""
        if rule_name is None:
            return list(self._alerts)
        return [a for a in self._alerts if a.rule_name == rule_name]

    def clear_resolved(self) -> int:
        """Clear resolved alerts. Returns count removed."""
        before = len(self._alerts)
        self._alerts = [a for a in self._alerts if a.state != AlertState.RESOLVED]
        return before - len(self._alerts)

    def get_summary(self) -> dict[str, Any]:
        """Get alert summary."""
        firing = [a for a in self._alerts if a.state == AlertState.FIRING]
        pending = [a for a in self._alerts if a.state == AlertState.PENDING]
        return {
            "total_rules": len(self._rules),
            "firing": len(firing),
            "pending": len(pending),
            "firing_critical": sum(1 for a in firing if a.severity == AlertSeverity.CRITICAL),
            "firing_warning": sum(1 for a in firing if a.severity == AlertSeverity.WARNING),
            "firing_info": sum(1 for a in firing if a.severity == AlertSeverity.INFO),
        }
