import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import '@testing-library/jest-dom';
import { CheckpointTimeline } from './CheckpointTimeline.js';
import type { Checkpoint } from '../types.js';

function makeCheckpoint(overrides: Partial<Checkpoint> = {}): Checkpoint {
  return {
    id: 'cp-1',
    runId: 'run-123',
    step: 1,
    timestamp: Date.now(),
    status: 'active',
    summary: 'Initial checkpoint',
    stateSize: 1024,
    ...overrides,
  };
}

describe('CheckpointTimeline', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders empty state when no checkpoints', () => {
    render(<CheckpointTimeline checkpoints={[]} />);
    expect(screen.getByTestId('no-checkpoints')).toHaveTextContent('No checkpoints recorded');
  });

  it('renders checkpoints sorted by step', () => {
    const checkpoints = [
      makeCheckpoint({ step: 3, id: 'cp-3' }),
      makeCheckpoint({ step: 1, id: 'cp-1' }),
      makeCheckpoint({ step: 2, id: 'cp-2' }),
    ];
    render(<CheckpointTimeline checkpoints={checkpoints} />);

    const items = screen.getAllByTestId('checkpoint-item');
    expect(items).toHaveLength(3);
  });

  it('renders checkpoint summary', () => {
    const cp = makeCheckpoint({ summary: 'Checkpoint after web search' });
    render(<CheckpointTimeline checkpoints={[cp]} />);
    expect(screen.getByTestId('checkpoint-summary')).toHaveTextContent('Checkpoint after web search');
  });

  it('renders checkpoint step number', () => {
    const cp = makeCheckpoint({ step: 5 });
    render(<CheckpointTimeline checkpoints={[cp]} />);
    const stepEl = screen.getByTestId('checkpoint-circle-5');
    expect(stepEl).toHaveTextContent('5');
  });

  it('calls onCheckpointSelect when a checkpoint is clicked', () => {
    const cp = makeCheckpoint({ step: 1 });
    const onSelect = vi.fn();
    render(<CheckpointTimeline checkpoints={[cp]} onCheckpointSelect={onSelect} />);
    fireEvent.click(screen.getByTestId('checkpoint-item'));
    expect(onSelect).toHaveBeenCalledWith(cp);
  });

  it('renders checkpoint timestamp formatted', () => {
    const cp = makeCheckpoint({ timestamp: 1234567890000 });
    render(<CheckpointTimeline checkpoints={[cp]} />);
    expect(screen.getByTestId('checkpoint-time')).toHaveTextContent(
      new Date(1234567890000).toLocaleString()
    );
  });

  it('formats state size in bytes', () => {
    const cp = makeCheckpoint({ stateSize: 512 });
    render(<CheckpointTimeline checkpoints={[cp]} />);
    expect(screen.getByTestId('checkpoint-size')).toHaveTextContent('512 B');
  });

  it('formats state size in KB', () => {
    const cp = makeCheckpoint({ stateSize: 2048 });
    render(<CheckpointTimeline checkpoints={[cp]} />);
    expect(screen.getByTestId('checkpoint-size')).toHaveTextContent('2.0 KB');
  });

  it('formats state size in MB', () => {
    const cp = makeCheckpoint({ stateSize: 2 * 1024 * 1024 });
    render(<CheckpointTimeline checkpoints={[cp]} />);
    expect(screen.getByTestId('checkpoint-size')).toHaveTextContent('2.0 MB');
  });

  it('renders completed checkpoints with green', () => {
    const cp = makeCheckpoint({ status: 'completed' });
    render(<CheckpointTimeline checkpoints={[cp]} />);
    const stepEl = screen.getByTestId('checkpoint-circle-1');
    expect(stepEl).toHaveClass('bg-green-500');
  });

  it('renders active checkpoints with amber', () => {
    const cp = makeCheckpoint({ status: 'active' });
    render(<CheckpointTimeline checkpoints={[cp]} />);
    const stepEl = screen.getByTestId('checkpoint-circle-1');
    expect(stepEl).toHaveClass('bg-amber-500');
  });

  it('renders failed checkpoints with red', () => {
    const cp = makeCheckpoint({ status: 'failed' });
    render(<CheckpointTimeline checkpoints={[cp]} />);
    const stepEl = screen.getByTestId('checkpoint-circle-1');
    expect(stepEl).toHaveClass('bg-red-500');
  });

  it('renders checkpoint status text', () => {
    const cp = makeCheckpoint({ status: 'completed' });
    render(<CheckpointTimeline checkpoints={[cp]} />);
    expect(screen.getByTestId('checkpoint-status')).toHaveTextContent('completed');
  });

  it('renders pending checkpoints with gray', () => {
    const cp = makeCheckpoint({ status: 'pending' });
    render(<CheckpointTimeline checkpoints={[cp]} />);
    const stepEl = screen.getByTestId('checkpoint-circle-1');
    expect(stepEl).toHaveClass('bg-gray-400');
  });
});
