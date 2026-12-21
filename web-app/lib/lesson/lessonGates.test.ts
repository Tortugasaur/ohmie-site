import { describe, expect, it } from "vitest";
import { benchFrozen, engineeringNeutral, mayRecordCompletion, reviewSkipAllowed } from "./lessonGates";

describe("review skip (Astra P1: review navigation created a pass on the learner route)", () => {
  it("shows only on the private QA route in a preview build with ?review=1", () => {
    expect(reviewSkipAllowed({ qa: true, previewBuild: true, reviewParam: "1" })).toBe(true);
  });

  it("never shows on a learner route, in production, or without the parameter", () => {
    expect(reviewSkipAllowed({ qa: false, previewBuild: true, reviewParam: "1" })).toBe(false);
    expect(reviewSkipAllowed({ qa: true, previewBuild: false, reviewParam: "1" })).toBe(false);
    expect(reviewSkipAllowed({ qa: true, previewBuild: true, reviewParam: null })).toBe(false);
    expect(reviewSkipAllowed({ qa: true, previewBuild: true, reviewParam: "true" })).toBe(false);
  });
});

describe("completion needs an earned check", () => {
  it("records after a passed check in a run with no skips", () => {
    expect(mayRecordCompletion({ checkPassed: true, skipped: false })).toBe(true);
  });

  it("never records after skipping, or without passing the check (abandonment included)", () => {
    expect(mayRecordCompletion({ checkPassed: true, skipped: true })).toBe(false);
    expect(mayRecordCompletion({ checkPassed: false, skipped: false })).toBe(false);
    expect(mayRecordCompletion({ checkPassed: false, skipped: true })).toBe(false);
  });
});

describe("solved benches freeze", () => {
  it("freezes only a solved attempt", () => {
    expect(benchFrozen({ solved: true })).toBe(true);
    expect(benchFrozen({ solved: false })).toBe(false);
    expect(benchFrozen(null)).toBe(false);
  });
});

describe("Engineering depth stays neutral during an unaided check (Astra P1: fault spoiler before Help)", () => {
  it("is neutral while the unaided attempt is unsolved and unassisted", () => {
    expect(engineeringNeutral({ unaidedActive: true, attempt: { solved: false, assisted: false } })).toBe(true);
  });

  it("shows full detail after Help, after the solve, and outside unaided checks", () => {
    expect(engineeringNeutral({ unaidedActive: true, attempt: { solved: false, assisted: true } })).toBe(false);
    expect(engineeringNeutral({ unaidedActive: true, attempt: { solved: true, assisted: false } })).toBe(false);
    expect(engineeringNeutral({ unaidedActive: false, attempt: { solved: false, assisted: false } })).toBe(false);
    expect(engineeringNeutral({ unaidedActive: true, attempt: null })).toBe(false);
  });
});
