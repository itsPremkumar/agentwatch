import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import '@testing-library/jest-dom';
import { AlertPanel } from './AlertPanel.js';
import type { Alert } from '../types.js';

function makeAlert(overrides: Partial<Alert> = {}): Alert {
  return {
    id: 'alert-1',
    runId: 'run-123',
    type: 'loop_detected',
    severity: 'critical',
    message: 'Infinite loop detected on tool "search"',
    timestamp: Date.now(),
    acknowledged: false,
    ...overrides,
  };
}

describe('AlertPanel', () => {
  it('renders empty state when no alerts', () => {
    render(<AlertPanel alerts={[]} />);
    expect(screen.getByTestId('no-alerts')).toHaveTextContent('No alerts');
  });

  it('renders active alerts', () => {
    const alerts = [makeAlert({ id: 'a1' }), makeAlert({ id: 'a2' })];
    render(<AlertPanel alerts={alerts} />);
    expect(screen.getAllByTestId(/alert-a/)).toHaveLength(2);
  });

  it('shows active alert count badge', () => {
    const alerts = [
      makeAlert({ id: 'a1', severity: 'warning' }),
      makeAlert({ id: 'a2', severity: 'critical' }),
      makeAlert({ id: 'a3', acknowledged: true }),
    ];
    render(<AlertPanel alerts={alerts} />);
    expect(screen.getByTestId('alert-count')).toHaveTextContent('2 active');
  });

  it('renders alert type label correctly', () => {
    const alerts = [makeAlert({ type: 'loop_detected' })];
    render(<AlertPanel alerts={alerts} />);
    expect(screen.getByTestId('alert-type')).toHaveTextContent('Infinite Loop');
  });

  it('renders cost_exceeded alert type', () => {
    const alert = makeAlert({ type: 'cost_exceeded', severity: 'warning' });
    render(<AlertPanel alerts={[alert]} />);
    expect(screen.getByTestId('alert-type')).toHaveTextContent('Cost Overrun');
  });

  it('renders timeout alert type', () => {
    const alert = makeAlert({ type: 'timeout', severity: 'warning' });
    render(<AlertPanel alerts={[alert]} />);
    expect(screen.getByTestId('alert-type')).toHaveTextContent('Timeout');
  });

  it('renders agent_crashed alert type', () => {
    const alert = makeAlert({ type: 'agent_crashed', severity: 'critical' });
    render(<AlertPanel alerts={[alert]} />);
    expect(screen.getByTestId('alert-type')).toHaveTextContent('Agent Crashed');
  });

  it('renders step_budget_exceeded alert type', () => {
    const alert = makeAlert({ type: 'step_budget_exceeded', severity: 'warning' });
    render(<AlertPanel alerts={[alert]} />);
    expect(screen.getByTestId('alert-type')).toHaveTextContent('Step Budget');
  });

  it('calls onAcknowledge when ack button clicked', () => {
    const onAck = vi.fn();
    const alert = makeAlert({ id: 'test-ack' });
    render(<AlertPanel alerts={[alert]} onAcknowledge={onAck} />);
    fireEvent.click(screen.getByTestId('ack-button'));
    expect(onAck).toHaveBeenCalledWith('test-ack');
  });

  it('calls onDismiss when dismiss button clicked', () => {
    const onDismiss = vi.fn();
    const alert = makeAlert({ id: 'test-dismiss' });
    render(<AlertPanel alerts={[alert]} onDismiss={onDismiss} />);
    fireEvent.click(screen.getByTestId('dismiss-button'));
    expect(onDismiss).toHaveBeenCalledWith('test-dismiss');
  });

  it('renders acknowledged alerts in a separate section', () => {
    const alerts = [
      makeAlert({ id: 'active', acknowledged: false }),
      makeAlert({ id: 'acked', acknowledged: true }),
    ];
    render(<AlertPanel alerts={alerts} />);
    expect(screen.getByTestId('acknowledged-section')).toHaveTextContent('Acknowledged (1)');
  });

  it('shows ack badge for acknowledged alerts', () => {
    const alerts = [makeAlert({ id: 'acked', acknowledged: true })];
    render(<AlertPanel alerts={alerts} />);
    expect(screen.getByTestId('ack-badge')).toBeInTheDocument();
  });

  it('does not show ack button for acknowledged alerts', () => {
    const alerts = [makeAlert({ id: 'acked', acknowledged: true })];
    render(<AlertPanel alerts={alerts} />);
    expect(screen.queryByTestId('ack-button')).not.toBeInTheDocument();
  });

  it('renders alert message text', () => {
    const alert = makeAlert({ message: 'Critical: 50 consecutive calls detected' });
    render(<AlertPanel alerts={[alert]} />);
    expect(screen.getByTestId('alert-message')).toHaveTextContent(
      'Critical: 50 consecutive calls detected'
    );
  });

  it('applies correct severity styling for critical', () => {
    const alert = makeAlert({ severity: 'critical' });
    render(<AlertPanel alerts={[alert]} />);
    const alertDiv = screen.getByTestId('alert-alert-1');
    expect(alertDiv.className).toContain('bg-red-50');
  });

  it('applies correct severity styling for info', () => {
    const alert = makeAlert({ severity: 'info' });
    render(<AlertPanel alerts={[alert]} />);
    const alertDiv = screen.getByTestId('alert-alert-1');
    expect(alertDiv.className).toContain('bg-blue-50');
  });

  it('applies correct severity styling for warning', () => {
    const alert = makeAlert({ severity: 'warning' });
    render(<AlertPanel alerts={[alert]} />);
    const alertDiv = screen.getByTestId('alert-alert-1');
    expect(alertDiv.className).toContain('bg-amber-50');
  });

  it('renders alert timestamp formatted', () => {
    const alert = makeAlert({ timestamp: 1234567890000 });
    render(<AlertPanel alerts={[alert]} />);
    expect(screen.getByTestId('alert-time')).toHaveTextContent(
      new Date(1234567890000).toLocaleString()
    );
  });

  it('hides acknowledged alerts behind opacity', () => {
    const alert = makeAlert({ id: 'a1', acknowledged: true });
    render(<AlertPanel alerts={[alert]} />);
    const panel = screen.getByTestId('alert-a1');
    expect(panel.className).toContain('opacity-50');
  });
});
