"""Report Generator — daily/weekly fleet health reports with trend analysis."""

from __future__ import annotations

import statistics
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Any


@dataclass
class DailyReport:
    """Daily fleet health report."""

    date: str
    total_agents: int
    healthy_agents: int
    total_tasks: int
    success_rate: float
    avg_latency_ms: float
    p95_latency_ms: float
    error_rate: float
    total_tokens: int
    total_cost_usd: float
    alerts_fired: int
    top_errors: list[dict[str, Any]]


@dataclass
class WeeklyReport:
    """Weekly fleet health report with trend analysis."""

    week_start: str
    week_end: str
    daily_reports: list[DailyReport]
    trend_summary: dict[str, Any]
    recommendations: list[str]


class ReportGenerator:
    """Generates daily and weekly fleet health reports."""

    def generate_daily_report(
        self,
        date: str,
        health_data: dict[str, Any],
        performance_data: dict[str, Any],
        cost_data: dict[str, Any],
        alert_data: dict[str, Any] | None = None,
    ) -> DailyReport:
        """Generate a daily fleet health report."""
        total_tasks = performance_data.get("total_tasks", 0)
        success_count = performance_data.get("success_count", 0)
        error_count = performance_data.get("error_count", 0)
        success_rate = success_count / total_tasks if total_tasks > 0 else 1.0
        error_rate = error_count / total_tasks if total_tasks > 0 else 0.0

        return DailyReport(
            date=date,
            total_agents=health_data.get("total_agents", 0),
            healthy_agents=health_data.get("healthy_agents", 0),
            total_tasks=total_tasks,
            success_rate=success_rate,
            avg_latency_ms=performance_data.get("avg_latency_ms", 0.0),
            p95_latency_ms=performance_data.get("p95_latency_ms", 0.0),
            error_rate=error_rate,
            total_tokens=cost_data.get("total_tokens", 0),
            total_cost_usd=cost_data.get("total_cost_usd", 0.0),
            alerts_fired=alert_data.get("alerts_fired", 0) if alert_data else 0,
            top_errors=performance_data.get("top_errors", []),
        )

    def generate_weekly_report(
        self,
        week_start: str,
        week_end: str,
        daily_reports: list[DailyReport],
    ) -> WeeklyReport:
        """Generate a weekly fleet health report with trends."""
        if not daily_reports:
            return WeeklyReport(
                week_start=week_start,
                week_end=week_end,
                daily_reports=[],
                trend_summary=self._empty_trend(),
                recommendations=["No data available for this week."],
            )

        trend = self._compute_trends(daily_reports)
        recommendations = self._generate_recommendations(daily_reports, trend)

        return WeeklyReport(
            week_start=week_start,
            week_end=week_end,
            daily_reports=daily_reports,
            trend_summary=trend,
            recommendations=recommendations,
        )

    def format_report_text(self, report: DailyReport | WeeklyReport) -> str:
        """Format a report as human-readable text."""
        lines: list[str] = []

        if isinstance(report, DailyReport):
            lines.append(f"=== Daily Fleet Report: {report.date} ===")
            lines.append(f"Total Agents: {report.total_agents}")
            lines.append(f"Healthy Agents: {report.healthy_agents}")
            lines.append(f"Total Tasks: {report.total_tasks}")
            lines.append(f"Success Rate: {report.success_rate:.2%}")
            lines.append(f"Avg Latency: {report.avg_latency_ms:.1f}ms")
            lines.append(f"P95 Latency: {report.p95_latency_ms:.1f}ms")
            lines.append(f"Error Rate: {report.error_rate:.2%}")
            lines.append(f"Total Tokens: {report.total_tokens:,}")
            lines.append(f"Total Cost: ${report.total_cost_usd:.4f}")
            lines.append(f"Alerts Fired: {report.alerts_fired}")
            if report.top_errors:
                lines.append("Top Errors:")
                for err in report.top_errors[:5]:
                    lines.append(f"  - {err.get('type', 'unknown')}: {err.get('count', 0)}")

        elif isinstance(report, WeeklyReport):
            lines.append(f"=== Weekly Fleet Report: {report.week_start} to {report.week_end} ===")
            trend = report.trend_summary
            lines.append(f"Avg Daily Tasks: {trend.get('avg_daily_tasks', 0)}")
            lines.append(f"Avg Success Rate: {trend.get('avg_success_rate', 0):.2%}")
            lines.append(f"Avg Latency: {trend.get('avg_latency_ms', 0):.1f}ms")
            lines.append(f"Latency Trend: {trend.get('latency_trend', 'stable')}")
            lines.append(f"Error Rate Trend: {trend.get('error_rate_trend', 'stable')}")
            lines.append(f"Cost Trend: {trend.get('cost_trend', 'stable')}")
            lines.append(f"Total Weekly Cost: ${trend.get('total_weekly_cost', 0):.4f}")
            lines.append(f"Peak Day: {trend.get('peak_day', 'N/A')}")
            lines.append("")
            lines.append("Recommendations:")
            for rec in report.recommendations:
                lines.append(f"  - {rec}")

        return "\n".join(lines)

    def _compute_trends(self, reports: list[DailyReport]) -> dict[str, Any]:
        """Compute trend data from daily reports."""
        if len(reports) < 2:
            return self._empty_trend()

        tasks = [r.total_tasks for r in reports]
        latencies = [r.avg_latency_ms for r in reports]
        error_rates = [r.error_rate for r in reports]
        costs = [r.total_cost_usd for r in reports]

        return {
            "avg_daily_tasks": int(statistics.mean(tasks)),
            "avg_success_rate": statistics.mean([r.success_rate for r in reports]),
            "avg_latency_ms": statistics.mean(latencies),
            "latency_trend": self._direction(latencies),
            "error_rate_trend": self._direction(error_rates),
            "cost_trend": self._direction(costs),
            "total_weekly_cost": sum(costs),
            "peak_day": max(reports, key=lambda r: r.total_tasks).date if reports else "N/A",
        }

    @staticmethod
    def _direction(values: list[float]) -> str:
        """Determine if values are trending up, down, or stable."""
        if len(values) < 2:
            return "stable"
        first_half = statistics.mean(values[: len(values) // 2])
        second_half = statistics.mean(values[len(values) // 2 :])
        diff = second_half - first_half
        threshold = abs(first_half) * 0.05 if first_half != 0 else 0.1
        if diff > threshold:
            return "increasing"
        if diff < -threshold:
            return "decreasing"
        return "stable"

    @staticmethod
    def _empty_trend() -> dict[str, Any]:
        """Return empty trend data."""
        return {
            "avg_daily_tasks": 0,
            "avg_success_rate": 0.0,
            "avg_latency_ms": 0.0,
            "latency_trend": "stable",
            "error_rate_trend": "stable",
            "cost_trend": "stable",
            "total_weekly_cost": 0.0,
            "peak_day": "N/A",
        }

    @staticmethod
    def _generate_recommendations(
        reports: list[DailyReport], trend: dict[str, Any]
    ) -> list[str]:
        """Generate actionable recommendations based on trends."""
        recommendations: list[str] = []

        if trend.get("error_rate_trend") == "increasing":
            recommendations.append("Error rate is increasing. Investigate recent failures and consider rolling back recent deployments.")

        if trend.get("latency_trend") == "increasing":
            recommendations.append("Latency is trending upward. Consider scaling up agents or optimizing task routing.")

        if trend.get("cost_trend") == "increasing":
            recommendations.append("Costs are rising. Review token usage patterns and consider model optimization.")

        avg_success = trend.get("avg_success_rate", 1.0)
        if avg_success < 0.95:
            recommendations.append(f"Average success rate is {avg_success:.1%}, below 95% target. Review failure patterns.")

        if not recommendations:
            recommendations.append("Fleet is healthy. Continue monitoring with current configuration.")

        return recommendations
