import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import '@testing-library/jest-dom';
import { AgentRunCard } from './AgentRunCard.js';
import type { AgentRun } from '../types.js';

function makeRun(overrides: Partial<AgentRun> = {}): AgentRun {
  return {
    runId: 'run-12345678-1234-1234-1234-123456789012',
    agentName: 'TestAgent',
    status: 'running',
    createdAt: Date.now(),
    currentStep: 5,
    maxSteps: 100,
    cost: 0.25,
    budget: 0.5,
    lastTool: 'search',
    ...overrides,
  };
}

describe('AgentRunCard', () => {
  it('renders agent name and status', () => {
    const run = makeRun();
    render(<AgentRunCard run={run} />);
    expect(screen.getByTestId('agent-name')).toHaveTextContent('TestAgent');
    expect(screen.getByTestId('status-badge')).toHaveTextContent('running');
  });

  it('renders run id (truncated)', () => {
    const run = makeRun();
    render(<AgentRunCard run={run} />);
    expect(screen.getByTestId('run-id')).toHaveTextContent('run-1234');
  });

  it('renders step count and cost', () => {
    const run = makeRun({ currentStep: 10, maxSteps: 50, cost: 0.15, budget: 1.0 });
    render(<AgentRunCard run={run} />);
    expect(screen.getByTestId('step-count')).toHaveTextContent('10 / 50');
    expect(screen.getByTestId('cost')).toHaveTextContent('$0.15 / $1.00');
  });

  it('renders last tool when present', () => {
    const run = makeRun({ lastTool: 'web-scraper' });
    render(<AgentRunCard run={run} />);
    expect(screen.getByTestId('last-tool')).toHaveTextContent('Last: web-scraper');
  });

  it('does not render last tool when absent', () => {
    const run = makeRun({ lastTool: undefined });
    render(<AgentRunCard run={run} />);
    expect(screen.queryByTestId('last-tool')).not.toBeInTheDocument();
  });

  it('renders last error when present', () => {
    const run = makeRun({ lastError: 'Connection timeout' });
    render(<AgentRunCard run={run} />);
    expect(screen.getByTestId('last-error')).toHaveTextContent('Connection timeout');
  });

  it('does not render error section when no error', () => {
    const run = makeRun();
    render(<AgentRunCard run={run} />);
    expect(screen.queryByTestId('last-error')).not.toBeInTheDocument();
  });

  it('calls onClick when clicked', () => {
    const run = makeRun();
    const onClick = vi.fn();
    render(<AgentRunCard run={run} onClick={onClick} />);
    fireEvent.click(screen.getByTestId('agent-run-card'));
    expect(onClick).toHaveBeenCalledWith(run);
  });

  it('applies selected styles when isSelected is true', () => {
    const run = makeRun();
    const { container } = render(<AgentRunCard run={run} isSelected={true} />);
    const card = container.querySelector('[data-testid="agent-run-card"]');
    expect(card).toHaveClass('border-blue-500');
    expect(card).toHaveClass('ring-2');
  });

  it('applies running status color', () => {
    const run = makeRun({ status: 'running' });
    render(<AgentRunCard run={run} />);
    const badge = screen.getByTestId('status-badge');
    expect(badge).toHaveClass('bg-blue-100');
  });

  it('applies failed status color', () => {
    const run = makeRun({ status: 'failed' });
    render(<AgentRunCard run={run} />);
    const badge = screen.getByTestId('status-badge');
    expect(badge).toHaveClass('bg-red-100');
  });

  it('applies completed status color', () => {
    const run = makeRun({ status: 'completed' });
    render(<AgentRunCard run={run} />);
    const badge = screen.getByTestId('status-badge');
    expect(badge).toHaveClass('bg-green-100');
  });

  it('shows correct status icon for running', () => {
    const run = makeRun({ status: 'running' });
    render(<AgentRunCard run={run} />);
    const icon = screen.getByTestId('status-icon');
    expect(icon).toHaveTextContent('▶');
  });

  it('shows correct status icon for completed', () => {
    const run = makeRun({ status: 'completed' });
    render(<AgentRunCard run={run} />);
    const icon = screen.getByTestId('status-icon');
    expect(icon).toHaveTextContent('✓');
  });

  it('shows correct status icon for failed', () => {
    const run = makeRun({ status: 'failed' });
    render(<AgentRunCard run={run} />);
    const icon = screen.getByTestId('status-icon');
    expect(icon).toHaveTextContent('✗');
  });

  it('shows red cost color when cost exceeds 80% of budget', () => {
    const run = makeRun({ cost: 0.45, budget: 0.5 });
    render(<AgentRunCard run={run} />);
    const costEl = screen.getByTestId('cost');
    expect(costEl).toHaveClass('text-red-600');
  });

  it('shows amber cost color when cost is 50-80% of budget', () => {
    const run = makeRun({ cost: 0.35, budget: 0.5 });
    render(<AgentRunCard run={run} />);
    const costEl = screen.getByTestId('cost');
    expect(costEl).toHaveClass('text-amber-600');
  });

  it('shows green cost color when cost is under 50% of budget', () => {
    const run = makeRun({ cost: 0.1, budget: 0.5 });
    render(<AgentRunCard run={run} />);
    const costEl = screen.getByTestId('cost');
    expect(costEl).toHaveClass('text-green-600');
  });

  it('renders checkpointed status', () => {
    const run = makeRun({ status: 'checkpointed' });
    render(<AgentRunCard run={run} />);
    expect(screen.getByTestId('status-badge')).toHaveTextContent('checkpointed');
  });

  it('renders recovered status', () => {
    const run = makeRun({ status: 'recovered' });
    render(<AgentRunCard run={run} />);
    expect(screen.getByTestId('status-badge')).toHaveTextContent('recovered');
  });

  it('renders created status', () => {
    const run = makeRun({ status: 'created' });
    render(<AgentRunCard run={run} />);
    expect(screen.getByTestId('status-badge')).toHaveTextContent('created');
  });

  it('does not call onClick when not provided', () => {
    const run = makeRun();
    render(<AgentRunCard run={run} />);
    expect(() => fireEvent.click(screen.getByTestId('agent-run-card'))).not.toThrow();
  });
});
