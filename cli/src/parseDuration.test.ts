import { describe, it, expect } from "vitest";
import { parseDuration, MULTIPLIERS } from "./parseDuration.js";

describe("parseDuration", () => {
  it("parses seconds", () => {
    expect(parseDuration("30s")).toBe(30_000);
  });
  it("parses milliseconds", () => {
    expect(parseDuration("500ms")).toBe(500);
  });
  it("parses minutes", () => {
    expect(parseDuration("2m")).toBe(120_000);
  });
  it("parses hours", () => {
    expect(parseDuration("1h")).toBe(3_600_000);
  });
  it("defaults unit to seconds", () => {
    expect(parseDuration("60")).toBe(60_000);
  });
  it("throws on garbage", () => {
    expect(() => parseDuration("abc")).toThrow(/Bad duration/);
  });
  it("throws on empty", () => {
    expect(() => parseDuration("")).toThrow();
  });
  it("handles mixed case", () => {
    expect(parseDuration("1S")).toBe(1_000);
  });
  it("zero value", () => {
    expect(parseDuration("0s")).toBe(0);
  });
  it("large value", () => {
    expect(parseDuration("3600s")).toBe(3_600_000);
  });
  it("whitespace is trimmed", () => {
    expect(parseDuration("  5s  ")).toBe(5_000);
  });
  it("MULTIPLIERS has all 4 units", () => {
    expect(MULTIPLIERS.ms).toBe(1);
    expect(MULTIPLIERS.s).toBe(1000);
    expect(MULTIPLIERS.m).toBe(60_000);
    expect(MULTIPLIERS.h).toBe(3_600_000);
  });
});