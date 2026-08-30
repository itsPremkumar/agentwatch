"""Tests for OpenTelemetry Integration."""

import pytest
from datetime import datetime, timedelta
from agentwatch.opentelemetry_integration import (
    OpenTelemetryIntegration,
    TraceSpan,
    Trace,
    SpanStatus,
    SpanEvent,
)


class TestTraceSpan:
    def test_create_span(self):
        span = TraceSpan(
            trace_id="trace-1",
            span_id="span-1",
            parent_span_id=None,
            name="root",
            start_time=datetime.utcnow(),
        )
        assert span.name == "root"
        assert span.status == SpanStatus.OK

    def test_span_duration(self):
        start = datetime.utcnow()
        end = start + timedelta(milliseconds=150)
        span = TraceSpan(
            trace_id="trace-1",
            span_id="span-1",
            parent_span_id=None,
            name="root",
            start_time=start,
            end_time=end,
        )
        assert span.duration_ms == pytest.approx(150.0, abs=1.0)

    def test_span_duration_not_ended(self):
        span = TraceSpan(
            trace_id="trace-1",
            span_id="span-1",
            parent_span_id=None,
            name="root",
            start_time=datetime.utcnow(),
        )
        assert span.duration_ms == 0.0

    def test_add_event(self):
        span = TraceSpan(
            trace_id="trace-1",
            span_id="span-1",
            parent_span_id=None,
            name="root",
            start_time=datetime.utcnow(),
        )
        event = span.add_event("processing_started")
        assert event.name == "processing_started"
        assert len(span.events) == 1

    def test_set_attribute(self):
        span = TraceSpan(
            trace_id="trace-1",
            span_id="span-1",
            parent_span_id=None,
            name="root",
            start_time=datetime.utcnow(),
        )
        span.set_attribute("key", "value")
        assert span.attributes["key"] == "value"


class TestOpenTelemetryIntegration:
    def test_start_trace(self):
        otel = OpenTelemetryIntegration()
        span = otel.start_trace("test-trace", agent_id="agent-1")
        assert span.trace_id is not None
        assert span.parent_span_id is None

    def test_start_span_child(self):
        otel = OpenTelemetryIntegration()
        root = otel.start_trace("test")
        child = otel.start_span(root.trace_id, "child", root.span_id, agent_id="agent-2")
        assert child is not None
        assert child.parent_span_id == root.span_id

    def test_start_span_no_trace(self):
        otel = OpenTelemetryIntegration()
        child = otel.start_span("nonexistent", "child", "parent")
        assert child is None

    def test_end_span(self):
        otel = OpenTelemetryIntegration()
        root = otel.start_trace("test")
        ended = otel.end_span(root.span_id)
        assert ended is not None
        assert ended.status == SpanStatus.OK
        assert ended.end_time is not None

    def test_end_span_with_error(self):
        otel = OpenTelemetryIntegration()
        root = otel.start_trace("test")
        otel.end_span(root.span_id, status=SpanStatus.ERROR)
        trace = otel.get_trace(root.trace_id)
        assert trace.error_count == 1

    def test_end_trace(self):
        otel = OpenTelemetryIntegration()
        root = otel.start_trace("test")
        trace = otel.end_trace(root.trace_id)
        assert trace is not None

    def test_get_trace(self):
        otel = OpenTelemetryIntegration()
        root = otel.start_trace("test")
        trace = otel.get_trace(root.trace_id)
        assert trace is not None
        assert trace.trace_id == root.trace_id

    def test_get_all_traces(self):
        otel = OpenTelemetryIntegration()
        otel.start_trace("trace-1")
        otel.start_trace("trace-2")
        assert len(otel.get_all_traces()) == 2

    def test_get_active_spans(self):
        otel = OpenTelemetryIntegration()
        root = otel.start_trace("test")
        active = otel.get_active_spans()
        assert len(active) == 1
        assert active[0].span_id == root.span_id

    def test_get_error_traces(self):
        otel = OpenTelemetryIntegration()
        root1 = otel.start_trace("ok-trace")
        root2 = otel.start_trace("error-trace")
        otel.end_span(root1.span_id, SpanStatus.OK)
        otel.end_span(root2.span_id, SpanStatus.ERROR)
        errors = otel.get_error_traces()
        assert len(errors) == 1

    def test_trace_summary(self):
        otel = OpenTelemetryIntegration()
        root = otel.start_trace("test")
        otel.end_span(root.span_id, SpanStatus.OK)
        summary = otel.get_trace_summary()
        assert summary["total_traces"] == 1
        assert summary["error_traces"] == 0
        assert summary["error_rate"] == 0.0

    def test_clear_old_traces(self):
        otel = OpenTelemetryIntegration()
        root = otel.start_trace("test")
        otel.end_span(root.span_id)
        # Manually set end time to old
        trace = otel.get_trace(root.trace_id)
        trace.root_span.end_time = datetime.utcnow() - timedelta(hours=2)
        removed = otel.clear_old_traces(max_age_minutes=60)
        assert removed == 1
        assert len(otel.get_all_traces()) == 0

    def test_agent_to_agent_call(self):
        otel = OpenTelemetryIntegration()
        root = otel.start_trace("agent-call", agent_id="agent-1")
        child = otel.start_span(root.trace_id, "agent-2-call", root.span_id, agent_id="agent-2")
        child.set_attribute("source_agent", "agent-1")
        child.set_attribute("target_agent", "agent-2")
        otel.end_span(child.span_id)
        trace = otel.get_trace(root.trace_id)
        calls = trace.get_agent_calls()
        assert len(calls) == 1
        assert calls[0]["source"] == "agent-1"

    def test_trace_duration_ms(self):
        import time
        otel = OpenTelemetryIntegration()
        root = otel.start_trace("test")
        time.sleep(0.01)  # 10ms delay
        otel.end_span(root.span_id)
        trace = otel.get_trace(root.trace_id)
        assert trace.duration_ms > 0
