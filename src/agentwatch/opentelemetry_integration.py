"""OpenTelemetry Integration — distributed tracing across agent-to-agent calls."""

from __future__ import annotations

import uuid
from dataclasses import dataclass, field
from datetime import datetime
from enum import Enum
from typing import Any


class SpanStatus(str, Enum):
    """Status of a trace span."""

    OK = "ok"
    ERROR = "error"
    TIMEOUT = "timeout"


@dataclass
class SpanEvent:
    """An event within a trace span."""

    name: str
    timestamp: datetime
    attributes: dict[str, Any] = field(default_factory=dict)


@dataclass
class TraceSpan:
    """A single trace span representing an operation."""

    trace_id: str
    span_id: str
    parent_span_id: str | None
    name: str
    start_time: datetime
    end_time: datetime | None = None
    status: SpanStatus = SpanStatus.OK
    attributes: dict[str, Any] = field(default_factory=dict)
    events: list[SpanEvent] = field(default_factory=list)
    agent_id: str = ""
    task_id: str = ""

    @property
    def duration_ms(self) -> float:
        """Duration of the span in milliseconds."""
        if self.end_time is None:
            return 0.0
        return (self.end_time - self.start_time).total_seconds() * 1000

    def add_event(self, name: str, attributes: dict[str, Any] | None = None) -> SpanEvent:
        """Add an event to the span."""
        event = SpanEvent(
            name=name,
            timestamp=datetime.utcnow(),
            attributes=attributes or {},
        )
        self.events.append(event)
        return event

    def set_attribute(self, key: str, value: Any) -> None:
        """Set an attribute on the span."""
        self.attributes[key] = value


@dataclass
class Trace:
    """A complete trace containing multiple spans."""

    trace_id: str
    spans: list[TraceSpan] = field(default_factory=list)
    root_span: TraceSpan | None = None

    @property
    def duration_ms(self) -> float:
        """Total duration of the trace (root span duration)."""
        if self.root_span:
            return self.root_span.duration_ms
        return 0.0

    @property
    def span_count(self) -> int:
        """Number of spans in the trace."""
        return len(self.spans)

    @property
    def error_count(self) -> int:
        """Number of spans with error status."""
        return sum(1 for s in self.spans if s.status == SpanStatus.ERROR)

    def get_agent_calls(self) -> list[dict[str, str]]:
        """Get agent-to-agent call relationships from spans."""
        calls = []
        for span in self.spans:
            source = span.attributes.get("source_agent", "")
            target = span.attributes.get("target_agent", "")
            if source and target:
                calls.append({"source": source, "target": target, "span_id": span.span_id})
        return calls


class OpenTelemetryIntegration:
    """Integrates OpenTelemetry distributed tracing for agent-to-agent calls."""

    def __init__(self, service_name: str = "agentwatch"):
        self.service_name = service_name
        self._traces: dict[str, Trace] = {}
        self._active_spans: dict[str, TraceSpan] = {}

    def start_trace(self, name: str, agent_id: str = "", attributes: dict[str, Any] | None = None) -> TraceSpan:
        """Start a new trace with a root span."""
        trace_id = str(uuid.uuid4())
        span_id = str(uuid.uuid4())[:16]
        span = TraceSpan(
            trace_id=trace_id,
            span_id=span_id,
            parent_span_id=None,
            name=name,
            start_time=datetime.utcnow(),
            agent_id=agent_id,
            attributes=attributes or {},
        )
        span.set_attribute("service.name", self.service_name)

        trace = Trace(trace_id=trace_id, spans=[span], root_span=span)
        self._traces[trace_id] = trace
        self._active_spans[span_id] = span
        return span

    def start_span(
        self,
        trace_id: str,
        name: str,
        parent_span_id: str,
        agent_id: str = "",
        attributes: dict[str, Any] | None = None,
    ) -> TraceSpan | None:
        """Start a child span within an existing trace."""
        trace = self._traces.get(trace_id)
        if trace is None:
            return None

        span_id = str(uuid.uuid4())[:16]
        span = TraceSpan(
            trace_id=trace_id,
            span_id=span_id,
            parent_span_id=parent_span_id,
            name=name,
            start_time=datetime.utcnow(),
            agent_id=agent_id,
            attributes=attributes or {},
        )
        span.set_attribute("service.name", self.service_name)
        trace.spans.append(span)
        self._active_spans[span_id] = span
        return span

    def end_span(
        self,
        span_id: str,
        status: SpanStatus = SpanStatus.OK,
        attributes: dict[str, Any] | None = None,
    ) -> TraceSpan | None:
        """End an active span."""
        span = self._active_spans.get(span_id)
        if span is None:
            return None

        span.end_time = datetime.utcnow()
        span.status = status
        if attributes:
            for key, value in attributes.items():
                span.set_attribute(key, value)
        del self._active_spans[span_id]
        return span

    def end_trace(self, trace_id: str, status: SpanStatus = SpanStatus.OK) -> Trace | None:
        """End a trace by ending its root span."""
        trace = self._traces.get(trace_id)
        if trace is None or trace.root_span is None:
            return None
        if trace.root_span.span_id in self._active_spans:
            self.end_span(trace.root_span.span_id, status)
        return trace

    def get_trace(self, trace_id: str) -> Trace | None:
        """Get a trace by ID."""
        return self._traces.get(trace_id)

    def get_all_traces(self) -> list[Trace]:
        """Get all traces."""
        return list(self._traces.values())

    def get_active_spans(self) -> list[TraceSpan]:
        """Get all currently active (unfinished) spans."""
        return list(self._active_spans.values())

    def get_error_traces(self) -> list[Trace]:
        """Get traces that contain at least one error span."""
        return [t for t in self._traces.values() if t.error_count > 0]

    def get_trace_summary(self) -> dict[str, Any]:
        """Get summary statistics across all traces."""
        traces = list(self._traces.values())
        total = len(traces)
        errors = sum(1 for t in traces if t.error_count > 0)
        durations = [t.duration_ms for t in traces if t.duration_ms > 0]

        return {
            "total_traces": total,
            "error_traces": errors,
            "error_rate": errors / total if total > 0 else 0.0,
            "avg_duration_ms": sum(durations) / len(durations) if durations else 0.0,
            "total_spans": sum(t.span_count for t in traces),
            "active_spans": len(self._active_spans),
        }

    def clear_old_traces(self, max_age_minutes: int = 60) -> int:
        """Clear traces older than max_age_minutes. Returns count removed."""
        cutoff = datetime.utcnow() - __import__("datetime").timedelta(minutes=max_age_minutes)
        to_remove = [
            tid for tid, t in self._traces.items()
            if t.root_span and t.root_span.end_time and t.root_span.end_time < cutoff
        ]
        for tid in to_remove:
            trace = self._traces[tid]
            for span in trace.spans:
                if span.span_id in self._active_spans:
                    del self._active_spans[span.span_id]
            del self._traces[tid]
        return len(to_remove)
