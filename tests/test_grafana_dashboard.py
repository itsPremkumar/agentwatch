"""Tests for Grafana Dashboard."""

import json
import pytest
from agentwatch.grafana_dashboard import GrafanaDashboard, DashboardPanel


class TestDashboardPanel:
    def test_create_panel(self):
        panel = DashboardPanel(
            title="Test Panel",
            panel_type="graph",
            targets=[{"expr": "test_metric"}],
        )
        assert panel.title == "Test Panel"
        assert panel.panel_type == "graph"

    def test_panel_defaults(self):
        panel = DashboardPanel(
            title="Test",
            panel_type="stat",
            targets=[],
        )
        assert panel.thresholds == []
        assert panel.unit == "short"


class TestGrafanaDashboard:
    def test_create_dashboard(self):
        dashboard = GrafanaDashboard()
        assert dashboard.title == "AgentWatch Fleet Dashboard"

    def test_add_panel(self):
        dashboard = GrafanaDashboard()
        panel = DashboardPanel(title="Test", panel_type="stat", targets=[])
        dashboard.add_panel(panel)
        assert len(dashboard._panels) == 1

    def test_generate_dashboard(self):
        dashboard = GrafanaDashboard()
        panel = DashboardPanel(title="Test", panel_type="stat", targets=[])
        dashboard.add_panel(panel)
        result = dashboard.generate_dashboard()
        assert "dashboard" in result
        assert result["dashboard"]["uid"] == "agentwatch-fleet"
        assert len(result["dashboard"]["panels"]) == 1

    def test_to_json(self):
        dashboard = GrafanaDashboard()
        result = dashboard.to_json()
        parsed = json.loads(result)
        assert "dashboard" in parsed

    def test_create_default_dashboard(self):
        dashboard = GrafanaDashboard.create_default_dashboard()
        assert len(dashboard._panels) >= 5

    def test_default_dashboard_has_health_panel(self):
        dashboard = GrafanaDashboard.create_default_dashboard()
        result = dashboard.generate_dashboard()
        titles = [p["title"] for p in result["dashboard"]["panels"]]
        assert "Fleet Health Status" in titles

    def test_default_dashboard_has_latency_panel(self):
        dashboard = GrafanaDashboard.create_default_dashboard()
        result = dashboard.generate_dashboard()
        titles = [p["title"] for p in result["dashboard"]["panels"]]
        assert "Average Latency" in titles

    def test_save_to_file(self, tmp_path):
        dashboard = GrafanaDashboard.create_default_dashboard()
        file_path = tmp_path / "dashboard.json"
        dashboard.save_to_file(str(file_path))
        assert file_path.exists()
        content = json.loads(file_path.read_text())
        assert "dashboard" in content

    def test_panel_grid_positions(self):
        dashboard = GrafanaDashboard()
        for i in range(4):
            dashboard.add_panel(DashboardPanel(
                title=f"Panel {i}",
                panel_type="stat",
                targets=[],
            ))
        assert dashboard._panels[0].grid_pos["x"] == 0
        assert dashboard._panels[1].grid_pos["x"] == 12
        assert dashboard._panels[2].grid_pos["y"] == 8
