import { describe, it, expect } from 'vitest';
import { versionCommand, getVersion } from '../../commands/version.js';

describe('version command', () => {
  it('should return version info with getVersion', () => {
    const info = getVersion();
    expect(info.name).toBe('taskwatch');
    expect(info.version).toBeTruthy();
    expect(info.nodeVersion).toBe(process.versions.node);
  });

  it('should log version when versionCommand is called', async () => {
    const originalLog = console.log;
    const calls: string[] = [];
    console.log = (...args: unknown[]) => calls.push(args.join(' '));

    await versionCommand();

    console.log = originalLog;

    expect(calls[0]).toContain('taskwatch');
    expect(calls[0]).toContain('v');
  });
});
