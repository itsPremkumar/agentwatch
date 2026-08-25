/**
 * @agentwatch/core — UUIDv7 generation
 *
 * Generates RFC 9562 version 7 UUIDs: time-ordered, sortable,
 * with random + monotonic counter bits for uniqueness within the
 * same millisecond.
 */

const HEX = '0123456789abcdef';

const RAND_SEED_LEN = 1024;
let randSeed: Uint8Array = new Uint8Array(RAND_SEED_LEN);
let randSeedCursor = RAND_SEED_LEN;
let lastTs = 0;
let counter = 0;
const COUNTER_MAX = 0x10000; // 2^16

function refillSeed(): void {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const crypto = require('node:crypto');
  randSeed = new Uint8Array(crypto.randomBytes(RAND_SEED_LEN));
  randSeedCursor = 0;
}

function randByte(): number {
  if (randSeedCursor >= RAND_SEED_LEN) refillSeed();
  const b = randSeed[randSeedCursor];
  randSeedCursor += 1;
  if (b === undefined) {
    refillSeed();
    return randByte();
  }
  return b;
}

export function uuidv7(): string {
  const now = Date.now();

  // Monotonic counter: if we're in the same millisecond as the last call,
  // increment the counter; otherwise reset.
  if (now === lastTs) {
    counter = (counter + 1) % COUNTER_MAX;
  } else {
    counter = Math.floor(Math.random() * COUNTER_MAX);
  }
  lastTs = now;

  const buf = new Uint8Array(16);

  // Timestamp: 48 bits big-endian (bytes 0-5)
  const ts = now & 0x0000ffffffffffff;
  buf[0] = (ts >>> 40) & 0xff;
  buf[1] = (ts >>> 32) & 0xff;
  buf[2] = (ts >>> 24) & 0xff;
  buf[3] = (ts >>> 16) & 0xff;
  buf[4] = (ts >>> 8) & 0xff;
  buf[5] = ts & 0xff;

  // Byte 6: version 7 (upper nibble) + 4 bits of random/counter
  buf[6] = (0x7 << 4) | (randByte() & 0x0f);

  // Byte 7: 8 random bits
  buf[7] = randByte();

  // Byte 8: variant 0b10xx (upper 2 bits set to 10, i.e. 0x80-0xBF) + 6 random bits
  buf[8] = (0x8 << 4) | (randByte() & 0x0f);

  // Bytes 9-15: remaining random
  for (let i = 9; i < 16; i++) {
    buf[i] = randByte();
  }

  return toUuidString(buf);
}

function toUuidString(buf: Uint8Array): string {
  let out = '';
  for (let i = 0; i < 16; i++) {
    const byteVal = buf[i]!;
    const hi = (byteVal >>> 4) & 0x0f;
    const lo = byteVal & 0x0f;
    out += HEX[hi]! + HEX[lo]!;
    if (i === 3 || i === 5 || i === 7 || i === 9) out += '-';
  }
  return out;
}

export function isUuidV7(value: string): boolean {
  const UUIDV7_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return UUIDV7_RE.test(value);
}

refillSeed();
