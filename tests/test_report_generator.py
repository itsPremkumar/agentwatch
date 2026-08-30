"""Tests for Report Generator."""

import pytest
from datetime import datetime
from agentwatch.report_generator import (
    ReportGenerator,
    DailyReport,
    WeeklyReport,
)


class TestDailyReport:
    def test_create_daily_report(self):
        report = DailyReport(
            date="2024-01-15",
            total_agents=10,
            healthy_agents=9,
            total_tasks=1000,
            success_rate=0.95,
            avg_latency_ms=150.0,
            p95_latency_ms=300.0,
            error_rate=0.05,
            total_tokens=50000,
            total_cost_usd=2.5,
            alerts_fired=3,
            top_errors=[{"type": "timeout", "count": 10}],
        )
        assert report.date == "2024-01-15"
        assert report.total_agents == 10


class TestReportGenerator:
    def test_generate_daily_report(self):
        gen = ReportGenerator()
        report = gen.generate_daily_report(
            date="2024-01-15",
            health_data={"total_agents": 10, "healthy_agents": 9},
            performance_data={
                "total_tasks": 1000,
                "success_count": 950,
                "error_count": 50,
                "avg_latency_ms": 150.0,
                "p95_latency_ms": 300.0,
            },
            cost_data={"total_tokens": 50000, "total_cost_usd": 2.5},
            alert_data={"alerts_fired": 3},
        )
        assert report.total_agents == 10
        assert report.healthy_agents == 9
        assert report.total_tasks == 1000
        assert report.success_rate == 0.95
        assert report.error_rate == 0.05

    def test_generate_daily_report_no_alerts(self):
        gen = ReportGenerator()
        report = gen.generate_daily_report(
            date="2024-01-15",
            health_data={"total_agents": 5, "healthy_agents": 5},
            performance_data={
                "total_tasks": 100,
                "success_count": 100,
                "error_count": 0,
                "avg_latency_ms": 100.0,
                "p95_latency_ms": 200.0,
            },
            cost_data={"total_tokens": 10000, "total_cost_usd": 0.5},
        )
        assert report.alerts_fired == 0

    def test_generate_weekly_report(self):
        gen = ReportGenerator()
        daily_reports = []
        for day in range(7):
            daily_reports.append(DailyReport(
                date=f"2024-01-{15+day}",
                total_agents=10,
                healthy_agents=9,
                total_tasks=1000,
                success_rate=0.95,
                avg_latency_ms=150.0 + day * 10,
                p95_latency_ms=300.0,
                error_rate=0.05,
                total_tokens=50000,
                total_cost_usd=2.5,
                alerts_fired=3,
                top_errors=[],
            ))
        report = gen.generate_weekly_report("2024-01-15", "2024-01-21", daily_reports)
        assert report.week_start == "2024-01-15"
        assert len(report.daily_reports) == 7

    def test_generate_weekly_report_empty(self):
        gen = ReportGenerator()
        report = gen.generate_weekly_report("2024-01-15", "2024-01-21", [])
        assert len(report.daily_reports) == 0
        assert len(report.recommendations) >= 1

    def test_format_daily_report(self):
        gen = ReportGenerator()
        report = gen.generate_daily_report(
            date="2024-01-15",
            health_data={"total_agents": 10, "healthy_agents": 9},
            performance_data={
                "total_tasks": 1000,
                "success_count": 950,
                "error_count": 50,
                "avg_latency_ms": 150.0,
                "p95_latency_ms": 300.0,
            },
            cost_data={"total_tokens": 50000, "total_cost_usd": 2.5},
        )
        text = gen.format_report_text(report)
        assert "Daily Fleet Report" in text
        assert "2024-01-15" in text
        assert "10" in text

    def test_format_weekly_report(self):
        gen = ReportGenerator()
        daily_reports = [
            DailyReport(
                date="2024-01-15",
                total_agents=10,
                healthy_agents=9,
                total_tasks=1000,
                success_rate=0.95,
                avg_latency_ms=150.0,
                p95_latency_ms=300.0,
                error_rate=0.05,
                total_tokens=50000,
                total_cost_usd=2.5,
                alerts_fired=3,
                top_errors=[],
            )
        ]
        report = gen.generate_weekly_report("2024-01-15", "2024-01-21", daily_reports)
        text = gen.format_report_text(report)
        assert "Weekly Fleet Report" in text
        assert "Recommendations" in text

    def test_trend_increasing(self):
        gen = ReportGenerator()
        daily_reports = []
        for day in range(7):
            daily_reports.append(DailyReport(
                date=f"2024-01-{15+day}",
                total_agents=10,
                healthy_agents=9,
                total_tasks=1000,
                success_rate=0.95,
                avg_latency_ms=100.0 + day * 50,
                p95_latency_ms=300.0,
                error_rate=0.05,
                total_tokens=50000,
                total_cost_usd=2.5,
                alerts_fired=3,
                top_errors=[],
            ))
        report = gen.generate_weekly_report("2024-01-15", "2024-01-21", daily_reports)
        assert report.trend_summary["latency_trend"] == "increasing"

    def test_trend_decreasing(self):
        gen = ReportGenerator()
        daily_reports = []
        for day in range(7):
            daily_reports.append(DailyReport(
                date=f"2024-01-{15+day}",
                total_agents=10,
                healthy_agents=9,
                total_tasks=1000,
                success_rate=0.95,
                avg_latency_ms=400.0 - day * 50,
                p95_latency_ms=300.0,
                error_rate=0.05,
                total_tokens=50000,
                total_cost_usd=2.5,
                alerts_fired=3,
                top_errors=[],
            ))
        report = gen.generate_weekly_report("2024-01-15", "2024-01-21", daily_reports)
        assert report.trend_summary["latency_trend"] == "decreasing"

    def test_recommendations_for_increasing_errors(self):
        gen = ReportGenerator()
        daily_reports = []
        for day in range(7):
            daily_reports.append(DailyReport(
                date=f"2024-01-{15+day}",
                total_agents=10,
                healthy_agents=9,
                total_tasks=1000,
                success_rate=0.95,
                avg_latency_ms=150.0,
                p95_latency_ms=300.0,
                error_rate=0.01 + day * 0.02,
                total_tokens=50000,
                total_cost_usd=2.5,
                alerts_fired=3,
                top_errors=[],
            ))
        report = gen.generate_weekly_report("2024-01-15", "2024-01-21", daily_reports)
        assert any("Error rate" in r for r in report.recommendations)

    def test_recommendations_healthy_fleet(self):
        gen = ReportGenerator()
        daily_reports = []
        for day in range(7):
            daily_reports.append(DailyReport(
                date=f"2024-01-{15+day}",
                total_agents=10,
                healthy_agents=10,
                total_tasks=1000,
                success_rate=0.99,
                avg_latency_ms=100.0,
                p95_latency_ms=200.0,
                error_rate=0.01,
                total_tokens=50000,
                total_cost_usd=2.5,
                alerts_fired=0,
                top_errors=[],
            ))
        report = gen.generate_weekly_report("2024-01-15", "2024-01-21", daily_reports)
        assert any("healthy" in r.lower() for r in report.recommendations)
