"""Grafana Dashboard — real-time fleet visualization with alert thresholds."""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from typing import Any


@dataclass
class DashboardPanel:
    """A single Grafana dashboard panel."""

    title: str
    panel_type: str  # "graph", "gauge", "stat", "table", "heatmap"
    targets: list[dict[str, str]]
    grid_pos: dict[str, int] = field(default_factory=lambda: {"h": 8, "w": 12, "x": 0, "y": 0})
    thresholds: list[dict[str, Any]] = field(default_factory=list)
    unit: str = "short"
    description: str = ""


class GrafanaDashboard:
    """Generates Grafana dashboard JSON for fleet observability."""

    def __init__(self, title: str = "AgentWatch Fleet Dashboard", uid: str = "agentwatch-fleet"):
        self.title = title
        self.uid = uid
        self._panels: list[DashboardPanel] = []

    def add_panel(self, panel: DashboardPanel) -> None:
        """Add a panel to the dashboard."""
        panel.grid_pos["x"] = (len(self._panels) % 2) * 12
        panel.grid_pos["y"] = (len(self._panels) // 2) * 8
        self._panels.append(panel)

    def generate_dashboard(self) -> dict[str, Any]:
        """Generate the full Grafana dashboard JSON."""
        return {
            "dashboard": {
                "id": None,
                "uid": self.uid,
                "title": self.title,
                "tags": ["agentwatch", "fleet", "observability"],
                "timezone": "UTC",
                "schemaVersion": 38,
                "refresh": "10s",
                "panels": [self._panel_to_json(p) for p in self._panels],
                "time": {"from": "now-6h", "to": "now"},
                "timepicker": {"refresh_intervals": ["5s", "10s", "30s", "1m", "5m"]},
                "templating": {"list": []},
                "annotations": {"list": []},
            },
            "overwrite": True,
        }

    def to_json(self) -> str:
        """Return the dashboard as a JSON string."""
        return json.dumps(self.generate_dashboard(), indent=2)

    @staticmethod
    def create_default_dashboard() -> "GrafanaDashboard":
        """Create a default fleet observability dashboard."""
        dashboard = GrafanaDashboard()

        dashboard.add_panel(DashboardPanel(
            title="Fleet Health Status",
            panel_type="stat",
            targets=[{"expr": "agentwatch_fleet_healthy_agents", "legendFormat": "Healthy"}],
            thresholds=[
                {"value": 0, "colorMode": "critical", "op": "lt", "fill": True, "line": True},
                {"value": 5, "colorMode": "warning", "op": "lt", "fill": True, "line": True},
                {"value": 10, "colorMode": "ok", "op": "gt", "fill": True, "line": True},
            ],
            unit="short",
            description="Number of healthy agents in the fleet",
        ))

        dashboard.add_panel(DashboardPanel(
            title="Average Latency",
            panel_type="graph",
            targets=[{"expr": "agentwatch_avg_latency_ms", "legendFormat": "Avg Latency"}],
            thresholds=[
                {"value": 500, "colorMode": "warning", "op": "gt"},
                {"value": 1000, "colorMode": "critical", "op": "gt"},
            ],
            unit="ms",
            description="Average task latency across the fleet",
        ))

        dashboard.add_panel(DashboardPanel(
            title="Error Rate",
            panel_type="gauge",
            targets=[{"expr": "agentwatch_error_rate", "legendFormat": "Error Rate"}],
            thresholds=[
                {"value": 0.05, "colorMode": "warning", "op": "gt"},
                {"value": 0.1, "colorMode": "critical", "op": "gt"},
            ],
            unit="percentunit",
            description="Fleet-wide error rate",
        ))

        dashboard.add_panel(DashboardPanel(
            title="Throughput (tasks/min)",
            panel_type="graph",
            targets=[{"expr": "agentwatch_throughput_per_minute", "legendFormat": "Tasks/min"}],
            unit="short",
            description="Task throughput across the fleet",
        ))

        dashboard.add_panel(DashboardPanel(
            title="Total Token Usage",
            panel_type="stat",
            targets=[{"expr": "agentwatch_total_tokens", "legendFormat": "Tokens"}],
            unit="short",
            description="Total tokens consumed across all agents",
        ))

        dashboard.add_panel(DashboardPanel(
            title="Cost per Hour",
            panel_type="graph",
            targets=[{"expr": "agentwatch_cost_per_hour_usd", "legendFormat": "$/hr"}],
            unit="currencyUSD",
            description="Cost per hour across the fleet",
        ))

        dashboard.add_panel(DashboardPanel(
            title="Top Agents by Latency",
            panel_type="table",
            targets=[{"expr": "topk(10, agentwatch_agent_latency_ms)", "legendFormat": "{{agent_id}}"}],
            unit="ms",
            description="Top 10 agents by current latency",
        ))

        dashboard.add_panel(DashboardPanel(
            title="Offline Agents",
            panel_type="stat",
            targets=[{"expr": "agentwatch_offline_agents", "legendFormat": "Offline"}],
            thresholds=[
                {"value": 0, "colorMode": "ok"},
                {"value": 1, "colorMode": "warning", "op": "gt"},
                {"value": 3, "colorMode": "critical", "op": "gt"},
            ],
            unit="short",
            description="Number of offline agents",
        ))

        return dashboard

    def _panel_to_json(self, panel: DashboardPanel) -> dict[str, Any]:
        """Convert a DashboardPanel to Grafana JSON format."""
        return {
            "id": hash(panel.title) % 10000,
            "title": panel.title,
            "type": panel.panel_type,
            "datasource": {"type": "prometheus", "uid": "prometheus"},
            "targets": panel.targets,
            "gridPos": panel.grid_pos,
            "thresholds": panel.thresholds,
            "unit": panel.unit,
            "description": panel.description,
            "options": self._panel_options(panel.panel_type),
        }

    @staticmethod
    def _panel_options(panel_type: str) -> dict[str, Any]:
        """Return default options for a panel type."""
        if panel_type == "gauge":
            return {"showThresholdLabels": True, "showThresholdMarkers": True}
        return {}

    def save_to_file(self, path: str) -> None:
        """Save the dashboard JSON to a file."""
        with open(path, "w") as f:
            f.write(self.to_json())
