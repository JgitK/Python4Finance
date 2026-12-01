import { describe, expect, it } from "vitest";
import { biggestMove, capFloor, LAST_STEP, PRESETS, presetOfStep, sameSettings, STEP_COUNT } from "./helpers";

describe("presets", () => {
  it("has four presets, from no rules to the pull by uncertainty", () => {
    expect(PRESETS).toHaveLength(4);
    expect(PRESETS[0].settings).toEqual({ shorts: true, cap: null, shrinkCov: false, trust: 1, uncertainty: true });
    expect(PRESETS[3].settings).toEqual({ shorts: false, cap: 0.25, shrinkCov: false, trust: 0.3, uncertainty: true });
  });

  it("adds one fix at a time", () => {
    expect(PRESETS[1].settings.shorts).toBe(false);
    expect(PRESETS[2].settings.cap).toBe(0.25);
    expect(PRESETS[3].settings.trust).toBe(0.3);
    PRESETS.forEach((p) => expect(p.settings.shrinkCov).toBe(false));
  });

  it("maps the 6 steps of chapters 3 and 4 to a preset", () => {
    expect(STEP_COUNT).toBe(6);
    expect(LAST_STEP).toBe(5);
    expect([0, 1, 2, 3, 4, 5].map(presetOfStep)).toEqual([0, 0, 1, 2, 3, 3]);
    expect(presetOfStep(-1)).toBe(0);
    expect(presetOfStep(99)).toBe(3);
  });
});

describe("sameSettings", () => {
  it("compares the five fields", () => {
    expect(sameSettings(PRESETS[2].settings, { ...PRESETS[2].settings })).toBe(true);
    expect(sameSettings(PRESETS[2].settings, { ...PRESETS[2].settings, cap: 0.3 })).toBe(false);
    expect(sameSettings(PRESETS[3].settings, { ...PRESETS[3].settings, uncertainty: false })).toBe(false);
  });

  it("reads a missing uncertainty field as false", () => {
    const a = { shorts: false, cap: 0.25, shrinkCov: false, trust: 0.5 };
    expect(sameSettings(a, { ...a, uncertainty: false })).toBe(true);
  });
});

describe("capFloor", () => {
  it("is 10% for a big basket", () => {
    expect(capFloor(12)).toBeCloseTo(0.1, 12);
  });

  it("is 1/n rounded up to the next 5% for a small basket", () => {
    expect(capFloor(3)).toBeCloseTo(0.35, 12);
    expect(capFloor(4)).toBeCloseTo(0.25, 12);
    expect(capFloor(2)).toBeCloseTo(0.5, 12);
    expect(capFloor(7)).toBeCloseTo(0.15, 12);
  });
});

describe("biggestMove", () => {
  it("finds the stock whose weight changes most", () => {
    expect(biggestMove(["A", "B", "C"], [0.2, 0.41, 0.39], [0.3, 0.1, 0.6])).toEqual({ ticker: "B", from: 0.41, to: 0.1 });
  });

  it("gives null for empty or uneven input", () => {
    expect(biggestMove([], [], [])).toBeNull();
    expect(biggestMove(["A"], [1], [])).toBeNull();
  });
});
