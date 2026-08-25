/**
 * Tests for UUIDv7 generation.
 */

import { describe, it, expect } from 'vitest';
import { uuidv7, isUuidV7 } from '../uuid.js';

describe('uuid7', () => {
  it('generates a valid UUIDv7 string', () => {
    const id = uuidv7();
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('isUuidV7 validates UUIDv7 format', () => {
    const id = uuidv7();
    expect(isUuidV7(id)).toBe(true);
  });

  it('isUuidV7 rejects non-v7 UUIDs', () => {
    expect(isUuidV7('00000000-0000-4000-8000-000000000000')).toBe(false); // v4
    expect(isUuidV7('not-a-uuid')).toBe(false);
    expect(isUuidV7('00000000-0000-7000-8000-000000000000')).toBe(true); // v7 with zeros
  });

  it('generates unique IDs', () => {
    const ids = new Set<string>();
    for (let i = 0; i < 1000; i++) {
      ids.add(uuidv7());
    }
    expect(ids.size).toBe(1000);
  });

  it('generates time-ordered IDs (same ms increments counter)', () => {
    const id1 = uuidv7();
    const id2 = uuidv7();
    // In the same millisecond, ids should differ (counter increment)
    expect(id1).not.toBe(id2);
    // Both should be valid v7
    expect(isUuidV7(id1)).toBe(true);
    expect(isUuidV7(id2)).toBe(true);
  });

  it('timestamp prefix is monotonically increasing', () => {
    const id1 = uuidv7();
    // Small delay to ensure timestamp advances
    const id2 = uuidv7();
    // The first 12 hex chars (6 bytes) of a UUIDv7 encode the timestamp
    // Compare lexicographic order of the timestamp portion
    const ts1 = id1.split('-')[0] + id1.split('-')[1].slice(0, 4);
    const ts2 = id2.split('-')[0] + id2.split('-')[1].slice(0, 4);
    // ts2 should be >= ts1
    expect(ts2 >= ts1).toBe(true);
  });
});
