import { describe, expect, it } from "vitest";
import {
  computeSliderMetrics,
  formatSliderValue,
  isSliderValueInGoal,
  parseSliderKind,
} from "./sliderEval";

describe("isSliderValueInGoal", () => {
  it("matches inclusive bounds across single and multiple intervals", () => {
    expect(isSliderValueInGoal(2.5, [[2.48, 2.53]])).toBe(true);
    expect(isSliderValueInGoal(2.48, [[2.48, 2.53]])).toBe(true);
    expect(isSliderValueInGoal(2.53, [[2.48, 2.53]])).toBe(true);
    expect(isSliderValueInGoal(2.4, [[2.48, 2.53]])).toBe(false);
    expect(
      isSliderValueInGoal(9.2, [
        [1, 3],
        [9, 10],
      ]),
    ).toBe(true);
  });

  it("supports optional tolerance and reversed interval endpoints", () => {
    expect(isSliderValueInGoal(2.45, [[2.48, 2.53]], 0.05)).toBe(true);
    expect(isSliderValueInGoal(2.4, [[2.48, 2.53]], 0.05)).toBe(false);
    expect(isSliderValueInGoal(5, [[10, 2]])).toBe(true);
  });

  it("rejects non-finite values or empty intervals", () => {
    expect(isSliderValueInGoal(Number.NaN, [[0, 10]])).toBe(false);
    expect(isSliderValueInGoal(5, [])).toBe(false);
  });
});

describe("formatSliderValue", () => {
  it("formats Swift printf-style specifiers accurately", () => {
    expect(formatSliderValue(2, "%.1f A")).toBe("2.0 A");
    expect(formatSliderValue(50, "%.0f%%")).toBe("50%");
    expect(formatSliderValue(0.75, "%.2f V")).toBe("0.75 V");
    expect(formatSliderValue(42.6, "%d ms")).toBe("43 ms");
    expect(formatSliderValue(10, "%.0f:1")).toBe("10:1");
    expect(formatSliderValue(10000, "%.0f Ω")).toBe("10000 Ω");
    expect(formatSliderValue(-0.001, "%.0f°")).toBe("0°");
  });

  it("falls back cleanly when inputFormat is omitted", () => {
    expect(formatSliderValue(12)).toBe("12");
    expect(formatSliderValue(1.25)).toBe("1.25");
  });
});

describe("parseSliderKind", () => {
  it("parses parameterized and bare slider kinds", () => {
    expect(parseSliderKind("indCurrentField(l: 1.0)")).toEqual({
      base: "indCurrentField",
      params: { l: 1 },
    });
    expect(parseSliderKind("adcRead(vref: 3.3, bits: 10.0)")).toEqual({
      base: "adcRead",
      params: { vref: 3.3, bits: 10 },
    });
    expect(parseSliderKind("fkTwoLinkElbow(l1: 4.0, l2: 3.0, theta1: 30.0)")).toEqual({
      base: "fkTwoLinkElbow",
      params: { l1: 4, l2: 3, theta1: 30 },
    });
    expect(parseSliderKind("binaryBuild")).toEqual({
      base: "binaryBuild",
      params: {},
    });
  });
});

describe("computeSliderMetrics", () => {
  it("computes accurate ADC counts across bit depths and reference voltages", () => {
    expect(computeSliderMetrics("adcRead(vref: 5.0, bits: 10.0)", 2.5).primaryValue).toBe(
      "512 / 1023",
    );
    expect(computeSliderMetrics("adcRead(vref: 3.3, bits: 10.0)", 2.0).primaryValue).toBe(
      "620 / 1023",
    );
    expect(computeSliderMetrics("adcRead(vref: 1.1, bits: 10.0)", 0.75).primaryValue).toBe(
      "698 / 1023",
    );
    expect(computeSliderMetrics("adcRead(vref: 5.0, bits: 3.0)", 3.5).primaryValue).toBe(
      "5 / 7",
    );
  });

  it("computes voltage divider, RC charging, inductor energy & reactance", () => {
    expect(computeSliderMetrics("divider(r1: 10000.0, vin: 5.0)", 10000).primaryValue).toBe(
      "2.50 V",
    );
    expect(computeSliderMetrics("rcCharging(tau: 1.0)", 1.0).primaryValue).toBe("63.2%");
    expect(computeSliderMetrics("indCurrentField(l: 1.0)", 2.0).primaryValue).toBe("2.00 J");
    expect(computeSliderMetrics("indFreq(l: 0.01)", 1000).primaryValue).toBe("62.8 Ω");
    expect(computeSliderMetrics("indRL(v: 5.0, r: 5.0)", 1.0).primaryValue).toBe("0.20 s");
    expect(computeSliderMetrics("indBuck(vin: 12.0)", 42).primaryValue).toBe("5.04 V");
  });

  it("computes robotics kinematics, gear ratio, stepper, servo, sonar, and tone", () => {
    expect(computeSliderMetrics("fkOneLink(l: 5.0)", 90).primaryValue).toBe("(0.00, 5.00)");
    expect(
      computeSliderMetrics("fkTwoLinkElbow(l1: 4.0, l2: 3.0, theta1: 0.0)", 0).primaryValue,
    ).toBe("(7.00, 0.00)");
    expect(computeSliderMetrics("gearRatio(rpmIn: 3000.0)", 10).primaryValue).toBe("300 RPM");
    expect(computeSliderMetrics("stepperAngle(stepDeg: 1.8)", 50).primaryValue).toBe("90.0°");
    expect(computeSliderMetrics("servoPulse", 1.5).primaryValue).toBe("90°");
    expect(computeSliderMetrics("sonarRange", 5.83).primaryValue).toBe("100.0 cm");
    expect(computeSliderMetrics("toneFreq", 440).primaryValue).toBe("440 Hz (A4)");
    expect(computeSliderMetrics("binaryBuild", 10).primaryValue).toBe("1010");
  });

  it("computes battery budgets, PWM, averaging, PID, and graceful fallback", () => {
    expect(computeSliderMetrics("avgReads(noise: 8.0)", 16).primaryValue).toBe("±2.0 counts");
    expect(computeSliderMetrics("pwmDuty", 127.5).primaryValue).toBe("50.0%");
    expect(computeSliderMetrics("deviceBudget", 30).primaryValue).toContain("yr");
    expect(computeSliderMetrics("sleepLife", 90).primaryValue).toContain("mo");
    expect(computeSliderMetrics("diffSteer", 70).primaryValue).toBe("27°/s");

    const fallback = computeSliderMetrics("futureUnknownKind", 42);
    expect(fallback.primaryValue).toBe("42");
    expect(fallback.normalizedMeter).toBeGreaterThanOrEqual(0);
    expect(fallback.normalizedMeter).toBeLessThanOrEqual(1);
  });
});
