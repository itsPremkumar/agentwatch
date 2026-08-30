"""Prometheus Metrics Exporter — custom metrics for agent behavior patterns."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass
class MetricSample:
    """A single metric sample."""

    name: str
    labels: dict[str, str]
    value: float
    timestamp: float | None = None


class PrometheusMetricsExporter:
    """Exports metrics in Prometheus exposition format."""

    def __init__(self, prefix: str = "agentwatch"):
        self.prefix = prefix
        self._counters: dict[str, dict[tuple[str, ...], float]] = {}
        self._gauges: dict[str, dict[tuple[str, ...], float]] = {}
        self._histograms: dict[str, dict[tuple[str, ...], list[float]]] = {}
        self._label_keys: dict[str, tuple[str, ...]] = {}

    def counter(self, name: str, labels: dict[str, str], value: float = 1.0) -> None:
        """Increment a counter metric."""
        label_keys = tuple(sorted(labels.keys()))
        self._label_keys[name] = label_keys
        key = tuple(labels[k] for k in label_keys)
        if name not in self._counters:
            self._counters[name] = {}
        self._counters[name][key] = self._counters[name].get(key, 0.0) + value

    def gauge(self, name: str, labels: dict[str, str], value: float) -> None:
        """Set a gauge metric value."""
        label_keys = tuple(sorted(labels.keys()))
        self._label_keys[name] = label_keys
        key = tuple(labels[k] for k in label_keys)
        if name not in self._gauges:
            self._gauges[name] = {}
        self._gauges[name][key] = value

    def histogram(self, name: str, labels: dict[str, str], value: float) -> None:
        """Record a histogram observation."""
        label_keys = tuple(sorted(labels.keys()))
        self._label_keys[name] = label_keys
        key = tuple(labels[k] for k in label_keys)
        if name not in self._histograms:
            self._histograms[name] = {}
        if key not in self._histograms[name]:
            self._histograms[name][key] = []
        self._histograms[name][key].append(value)

    def format_labels(self, labels: dict[str, str]) -> str:
        """Format labels for Prometheus output."""
        if not labels:
            return ""
        parts = [f'{k}="{v}"' for k, v in sorted(labels.items())]
        return "{" + ",".join(parts) + "}"

    def render(self) -> str:
        """Render all metrics in Prometheus exposition format."""
        lines: list[str] = []

        # Counters
        for name, values in self._counters.items():
            metric_name = f"{self.prefix}_{name}"
            label_keys = self._label_keys.get(name, ())
            lines.append(f"# TYPE {metric_name} counter")
            for key, value in values.items():
                labels = dict(zip(label_keys, key))
                lines.append(f"{metric_name}{self.format_labels(labels)} {value}")
            lines.append("")

        # Gauges
        for name, values in self._gauges.items():
            metric_name = f"{self.prefix}_{name}"
            label_keys = self._label_keys.get(name, ())
            lines.append(f"# TYPE {metric_name} gauge")
            for key, value in values.items():
                labels = dict(zip(label_keys, key))
                lines.append(f"{metric_name}{self.format_labels(labels)} {value}")
            lines.append("")

        # Histograms
        for name, values in self._histograms.items():
            metric_name = f"{self.prefix}_{name}"
            label_keys = self._label_keys.get(name, ())
            lines.append(f"# TYPE {metric_name} histogram")
            for key, observations in values.items():
                labels = dict(zip(label_keys, key))
                sorted_obs = sorted(observations)
                count = len(sorted_obs)
                total = sum(sorted_obs)
                lines.append(f"{metric_name}_count{self.format_labels(labels)} {count}")
                lines.append(f"{metric_name}_sum{self.format_labels(labels)} {total}")
            lines.append("")

        return "\n".join(lines)

    def get_metric(self, name: str, metric_type: str = "counter") -> dict[tuple[str, ...], float] | None:
        """Get raw metric values by name and type."""
        if metric_type == "counter":
            return self._counters.get(name)
        elif metric_type == "gauge":
            return self._gauges.get(name)
        return None

    def reset(self) -> None:
        """Clear all metrics."""
        self._counters.clear()
        self._gauges.clear()
        self._histograms.clear()
