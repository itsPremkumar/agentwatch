"""AgentWatch Fleet Observability Pipeline.

Monitoring, metrics, tracing, and alerting for AI agent fleets.
"""

from .fleet_health_monitor import FleetHealthMonitor, HeartbeatRecord, AgentStatus, HealthReport
from .performance_metrics_collector import PerformanceMetricsCollector, TaskMetric, TaskStatus
from .cost_tracker import CostTracker, CostRecord, BudgetAlert, AlertSeverity, CostSummary
from .grafana_dashboard import GrafanaDashboard, DashboardPanel
from .opentelemetry_integration import OpenTelemetryIntegration, TraceSpan, Trace, SpanStatus, SpanEvent
from .prometheus_metrics_exporter import PrometheusMetricsExporter, MetricSample
from .alert_manager import AlertManager, AlertRule, Alert, AlertSeverity as _AlertSeverity, AlertState
from .report_generator import ReportGenerator, DailyReport, WeeklyReport

__version__ = "1.0.0"
__all__ = [
    "FleetHealthMonitor",
    "HeartbeatRecord",
    "AgentStatus",
    "HealthReport",
    "PerformanceMetricsCollector",
    "TaskMetric",
    "TaskStatus",
    "CostTracker",
    "CostRecord",
    "BudgetAlert",
    "AlertSeverity",
    "CostSummary",
    "GrafanaDashboard",
    "DashboardPanel",
    "OpenTelemetryIntegration",
    "TraceSpan",
    "Trace",
    "SpanStatus",
    "SpanEvent",
    "PrometheusMetricsExporter",
    "MetricSample",
    "AlertManager",
    "AlertRule",
    "Alert",
    "AlertState",
    "ReportGenerator",
    "DailyReport",
    "WeeklyReport",
]
