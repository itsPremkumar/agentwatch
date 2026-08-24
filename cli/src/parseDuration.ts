/**
 * Duration parser for CLI flags like `--timeout 30s`, `--timeout 500ms`.
 */
const DURATION_RE = /^(\d+)(ms|s|m|h)?$/i;

export const MULTIPLIERS: Record<string, number> = {
  ms: 1,
  s: 1000,
  m: 60_000,
  h: 3_600_000,
};

export function parseDuration(s: string): number {
  const m = DURATION_RE.exec(s.trim());
  if (!m) throw new Error(`Bad duration: ${s}`);
  const n = Number(m[1]!);
  const unit = (m[2] ?? "s").toLowerCase();
  const mult = MULTIPLIERS[unit];
  if (mult === undefined) throw new Error(`Bad duration unit: ${unit}`);
  return n * mult;
}
