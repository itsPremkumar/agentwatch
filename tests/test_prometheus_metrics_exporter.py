"""Tests for Prometheus Metrics Exporter."""

import pytest
from agentwatch.prometheus_metrics_exporter import PrometheusMetricsExporter


class TestPrometheusMetricsExporter:
    def test_counter(self):
        exporter = PrometheusMetricsExporter()
        exporter.counter("requests_total", {"agent_id": "agent-1"}, 1.0)
        metric = exporter.get_metric("requests_total")
        assert metric is not None

    def test_counter_accumulates(self):
        exporter = PrometheusMetricsExporter()
        exporter.counter("requests", {}, 1.0)
        exporter.counter("requests", {}, 2.0)
        metric = exporter.get_metric("requests")
        assert list(metric.values())[0] == 3.0

    def test_gauge(self):
        exporter = PrometheusMetricsExporter()
        exporter.gauge("cpu_usage", {"agent_id": "agent-1"}, 75.0)
        metric = exporter.get_metric("cpu_usage", "gauge")
        assert list(metric.values())[0] == 75.0

    def test_gauge_overwrites(self):
        exporter = PrometheusMetricsExporter()
        exporter.gauge("cpu_usage", {}, 50.0)
        exporter.gauge("cpu_usage", {}, 80.0)
        metric = exporter.get_metric("cpu_usage", "gauge")
        assert list(metric.values())[0] == 80.0

    def test_histogram(self):
        exporter = PrometheusMetricsExporter()
        for v in [1.0, 2.0, 3.0, 4.0, 5.0]:
            exporter.histogram("latency_seconds", {}, v)
        result = exporter.render()
        assert "latency_seconds_count 5" in result
        assert "latency_seconds_sum 15" in result

    def test_render_counters(self):
        exporter = PrometheusMetricsExporter()
        exporter.counter("requests_total", {"agent_id": "agent-1"}, 5.0)
        output = exporter.render()
        assert "# TYPE agentwatch_requests_total counter" in output
        assert 'agent_id="agent-1"' in output
        assert "agentwatch_requests_total" in output

    def test_render_gauges(self):
        exporter = PrometheusMetricsExporter()
        exporter.gauge("memory_usage", {"agent_id": "agent-1"}, 85.5)
        output = exporter.render()
        assert "# TYPE agentwatch_memory_usage gauge" in output
        assert "85.5" in output

    def test_render_histograms(self):
        exporter = PrometheusMetricsExporter()
        exporter.histogram("response_time", {}, 0.5)
        output = exporter.render()
        assert "# TYPE agentwatch_response_time histogram" in output

    def test_format_labels(self):
        exporter = PrometheusMetricsExporter()
        result = exporter.format_labels({"a": "1", "b": "2"})
        assert 'a="1"' in result
        assert 'b="2"' in result

    def test_format_labels_empty(self):
        exporter = PrometheusMetricsExporter()
        assert exporter.format_labels({}) == ""

    def test_reset(self):
        exporter = PrometheusMetricsExporter()
        exporter.counter("metric", {}, 1.0)
        exporter.reset()
        assert exporter.get_metric("metric") is None

    def test_multiple_label_sets(self):
        exporter = PrometheusMetricsExporter()
        exporter.counter("requests", {"agent_id": "agent-1"}, 5.0)
        exporter.counter("requests", {"agent_id": "agent-2"}, 3.0)
        metric = exporter.get_metric("requests")
        assert len(metric) == 2

    def test_render_multiple_metric_types(self):
        exporter = PrometheusMetricsExporter()
        exporter.counter("c", {}, 1.0)
        exporter.gauge("g", {}, 2.0)
        exporter.histogram("h", {}, 3.0)
        output = exporter.render()
        assert "counter" in output
        assert "gauge" in output
        assert "histogram" in output
