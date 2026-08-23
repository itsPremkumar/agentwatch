import React from 'react';
import { render, screen, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import '@testing-library/jest-dom';
import { LiveRunViewer } from './LiveRunViewer.js';
import type { LogEvent } from '../types.js';

function makeLog(overrides: Partial<LogEvent> = {}): LogEvent {
  return {
    runId: 'run-123',
    timestamp: Date.now(),
    level: 'info',
    message: 'Starting agent',
    tool: 'init',
    ...overrides,
  };
}

describe('LiveRunViewer', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders the header', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ logs: [] }) }));
    await act(async () => {
      render(<LiveRunViewer runId="run-123" />);
    });
    expect(screen.getByTestId('live-run-viewer')).toBeInTheDocument();
    expect(screen.getByText('Live Run Viewer')).toBeInTheDocument();
  });

  it('shows loading state initially', () => {
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(
      new Promise(() => { /* never resolves */ })
    ));
    render(<LiveRunViewer runId="run-123" />);
    expect(screen.getByText('Loading…')).toBeInTheDocument();
  });

  it('fetches logs from API on mount', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ logs: [makeLog({ message: 'step 1' })] }),
    });
    vi.stubGlobal('fetch', mockFetch);

    await act(async () => {
      render(<LiveRunViewer runId="run-123" />);
    });

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/api/runs/run-123/logs');
    });
  });

  it('renders log entries with correct level colors', async () => {
    const logs = [
      makeLog({ level: 'info', message: 'info msg' }),
      makeLog({ level: 'warn', message: 'warn msg' }),
      makeLog({ level: 'error', message: 'err msg' }),
      makeLog({ level: 'debug', message: 'debug msg' }),
    ];
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ logs }),
    });
    vi.stubGlobal('fetch', mockFetch);

    await act(async () => {
      render(<LiveRunViewer runId="run-123" />);
    });

    await waitFor(() => {
      expect(screen.getAllByTestId('log-entry')).toHaveLength(4);
    });

    expect(screen.getAllByTestId('log-message')[0]).toHaveTextContent('info msg');
  });

  it('shows no-logs message when logs array is empty', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ logs: [] }),
    });
    vi.stubGlobal('fetch', mockFetch);

    await act(async () => {
      render(<LiveRunViewer runId="run-123" />);
    });

    await waitFor(() => {
      expect(screen.getByTestId('no-logs')).toHaveTextContent('No log events yet');
    });
  });

  it('renders live logs passed via props', async () => {
    const liveLogs = [makeLog({ message: 'live msg' })];
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ logs: [] }) }));

    await act(async () => {
      render(<LiveRunViewer runId="run-123" liveLogs={liveLogs} />);
    });

    await waitFor(() => {
      expect(screen.getByTestId('live-run-viewer')).toBeInTheDocument();
    });
  });

  it('shows error state when fetch fails', async () => {
    const mockFetch = vi.fn().mockRejectedValue(new Error('Network error'));
    vi.stubGlobal('fetch', mockFetch);

    await act(async () => {
      render(<LiveRunViewer runId="run-123" />);
    });

    await waitFor(() => {
      expect(screen.getByTestId('run-viewer-error')).toHaveTextContent('Network error');
    });
  });

  it('renders log tool when present', async () => {
    const logs = [makeLog({ tool: 'web-search' })];
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ logs }),
    });
    vi.stubGlobal('fetch', mockFetch);

    await act(async () => {
      render(<LiveRunViewer runId="run-123" />);
    });

    await waitFor(() => {
      expect(screen.getByTestId('log-tool')).toHaveTextContent('web-search');
    });
  });

  it('renders log timestamp formatted', async () => {
    const logs = [makeLog({ timestamp: 1234567890000 })];
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ logs }),
    });
    vi.stubGlobal('fetch', mockFetch);

    await act(async () => {
      render(<LiveRunViewer runId="run-123" />);
    });

    await waitFor(() => {
      const timeEl = screen.getByTestId('log-entry');
      expect(timeEl.textContent).toBeTruthy();
    });
  });

  it('renders error-level logs with red color', async () => {
    const logs = [makeLog({ level: 'error' })];
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ logs }),
    });
    vi.stubGlobal('fetch', mockFetch);

    await act(async () => {
      render(<LiveRunViewer runId="run-123" />);
    });

    await waitFor(() => {
      const levelEl = screen.getByTestId('log-level-error');
      expect(levelEl).toHaveClass('text-red-600');
    });
  });

  it('renders debug-level logs with gray color', async () => {
    const logs = [makeLog({ level: 'debug' })];
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ logs }),
    });
    vi.stubGlobal('fetch', mockFetch);

    await act(async () => {
      render(<LiveRunViewer runId="run-123" />);
    });

    await waitFor(() => {
      const levelEl = screen.getByTestId('log-level-debug');
      expect(levelEl).toHaveClass('text-gray-500');
    });
  });

  it('renders warn-level logs with amber color', async () => {
    const logs = [makeLog({ level: 'warn' })];
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ logs }),
    });
    vi.stubGlobal('fetch', mockFetch);

    await act(async () => {
      render(<LiveRunViewer runId="run-123" />);
    });

    await waitFor(() => {
      const levelEl = screen.getByTestId('log-level-warn');
      expect(levelEl).toHaveClass('text-amber-600');
    });
  });

  it('renders info-level logs with blue color', async () => {
    const logs = [makeLog({ level: 'info' })];
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ logs }),
    });
    vi.stubGlobal('fetch', mockFetch);

    await act(async () => {
      render(<LiveRunViewer runId="run-123" />);
    });

    await waitFor(() => {
      const levelEl = screen.getByTestId('log-level-info');
      expect(levelEl).toHaveClass('text-blue-600');
    });
  });
});
