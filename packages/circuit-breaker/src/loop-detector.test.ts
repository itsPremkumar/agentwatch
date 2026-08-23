import { describe, it, expect, beforeEach } from 'vitest';
import { LoopDetector, type LoopDetectorConfig } from '../src/loop-detector.js';

describe('LoopDetector', () => {
  let detector: LoopDetector;

  beforeEach(() => {
    detector = new LoopDetector();
  });

  it('should be created with default config', () => {
    const d = new LoopDetector();
    expect(d.historyLength).toBe(0);
    expect(d.getHistory()).toEqual([]);
  });

  it('should be created with custom config', () => {
    const d = new LoopDetector({ repetitionThreshold: 5, historySize: 20 });
    expect(d['config'].repetitionThreshold).toBe(5);
    expect(d['config'].historySize).toBe(20);
  });

  it('should throw if repetitionThreshold < 2', () => {
    expect(() => new LoopDetector({ repetitionThreshold: 1 })).toThrow(
      'repetitionThreshold must be >= 2'
    );
  });

  it('should throw if historySize < repetitionThreshold', () => {
    expect(() => new LoopDetector({ historySize: 2, repetitionThreshold: 5 })).toThrow(
      'historySize must be >= repetitionThreshold'
    );
  });

  it('should not break when calls are different', () => {
    expect(detector.recordCall('toolA')).toBeNull();
    expect(detector.recordCall('toolB')).toBeNull();
    expect(detector.recordCall('toolC')).toBeNull();
    expect(detector.historyLength).toBe(3);
  });

  it('should detect 3 consecutive identical calls (HN 3-line fix)', () => {
    expect(detector.recordCall('search')).toBeNull();
    expect(detector.recordCall('search')).toBeNull();
    const result = detector.recordCall('search');
    expect(result).not.toBeNull();
    expect(result!.shouldBreak).toBe(true);
    expect(result!.toolName).toBe('search');
    expect(result!.count).toBe(3);
    expect(result!.reason).toContain('search');
    expect(result!.reason).toContain('3 consecutive times');
  });

  it('should not break when 2 identical then 1 different', () => {
    expect(detector.recordCall('toolA')).toBeNull();
    expect(detector.recordCall('toolA')).toBeNull();
    expect(detector.recordCall('toolB')).toBeNull();
  });

  it('should count total consecutive repetitions beyond the threshold', () => {
    for (let i = 0; i < 5; i++) {
      const result = detector.recordCall('loop');
      if (i < 2) {
        expect(result).toBeNull();
      } else {
        // 3rd call (index 2) triggers the break with count=3,
        // subsequent calls have count=4, 5...
        expect(result).not.toBeNull();
        expect(result!.shouldBreak).toBe(true);
        expect(result!.count).toBe(i + 1);
      }
    }
  });

  it('should respect custom repetitionThreshold', () => {
    const d = new LoopDetector({ repetitionThreshold: 4 });
    expect(d.recordCall('x')).toBeNull();
    expect(d.recordCall('x')).toBeNull();
    expect(d.recordCall('x')).toBeNull();
    const result = d.recordCall('x');
    expect(result).not.toBeNull();
    expect(result!.count).toBe(4);
  });

  it('should trim history to historySize', () => {
    const d = new LoopDetector({ historySize: 3, repetitionThreshold: 3 });
    d.recordCall('a');
    d.recordCall('b');
    d.recordCall('c');
    d.recordCall('d');
    expect(d.historyLength).toBe(3);
    expect(d.getHistory()).toEqual(['b', 'c', 'd']);
  });

  it('should record timestamp in result', () => {
    const ts = 1234567890;
    detector.recordCall('a');
    detector.recordCall('a');
    const result = detector.recordCall('a', ts);
    expect(result!.detectedAt).toBe(ts);
  });

  it('should throw on empty tool name', () => {
    expect(() => detector.recordCall('')).toThrow('toolName must be a non-empty string');
  });

  it('should throw on non-string tool name', () => {
    expect(() => detector.recordCall(null as unknown as string)).toThrow(
      'toolName must be a non-empty string'
    );
  });

  it('should reset history', () => {
    detector.recordCall('a');
    detector.recordCall('a');
    detector.reset();
    expect(detector.historyLength).toBe(0);
    expect(detector.getHistory()).toEqual([]);
  });

  it('should not detect loop after reset', () => {
    detector.recordCall('a');
    detector.recordCall('a');
    detector.recordCall('a');
    detector.reset();
    expect(detector.recordCall('a')).toBeNull();
  });

  it('should handle alternating calls without false positives', () => {
    for (let i = 0; i < 10; i++) {
      const tool = `tool${i % 2}`;
      const result = detector.recordCall(tool);
      expect(result).toBeNull();
    }
  });

  it('should detect loop even after mixed calls if last 3 are identical', () => {
    detector.recordCall('a');
    detector.recordCall('b');
    detector.recordCall('c');
    expect(detector.recordCall('x')).toBeNull();
    expect(detector.recordCall('x')).toBeNull();
    const result = detector.recordCall('x');
    expect(result).not.toBeNull();
    expect(result!.shouldBreak).toBe(true);
  });
});
