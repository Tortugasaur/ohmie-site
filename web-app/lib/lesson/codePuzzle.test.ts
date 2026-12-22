import { describe, expect, it } from "vitest";
import type { CodePayload } from "../curriculum/types";
import {
  countFillBlanks,
  evaluateCodePuzzle,
  normalizeCodeAnswer,
  tokenizeCodeLine,
} from "./codePuzzle";

describe("countFillBlanks", () => {
  it("counts single and multiple blanks across lines", () => {
    expect(countFillBlanks(["print(___)"])).toBe(1);
    expect(countFillBlanks(["assign ___ = ___ & b;", "assign y = ___;"])).toBe(3);
    expect(countFillBlanks(["void setup() {}", "void loop() {}"])).toBe(0);
  });
});

describe("normalizeCodeAnswer", () => {
  it("trims whitespace without changing case", () => {
    expect(normalizeCodeAnswer("  Serial.println  ")).toBe("Serial.println");
    expect(normalizeCodeAnswer("\tHIGH\n")).toBe("HIGH");
  });
});

describe("evaluateCodePuzzle", () => {
  it("handles run mode", () => {
    const code: CodePayload = {
      language: "python",
      mode: "run",
      code: ['print("Hello, World!")'],
      output: ["Hello, World!"],
    };
    expect(evaluateCodePuzzle(code, { hasRun: false }).correct).toBe(false);
    expect(evaluateCodePuzzle(code, { hasRun: true }).correct).toBe(true);
  });

  it("handles fill mode with answers array and answer fallback", () => {
    const fillMulti: CodePayload = {
      language: "sv",
      mode: "fill",
      code: ["assign ___ = ~___;"],
      output: [],
      answers: ["x", "a"],
      chips: ["a", "x", "y"],
    };
    expect(evaluateCodePuzzle(fillMulti, { filledChips: ["x", null] }).correct).toBe(false);
    expect(evaluateCodePuzzle(fillMulti, { filledChips: ["a", "x"] }).correct).toBe(false);
    expect(evaluateCodePuzzle(fillMulti, { filledChips: ["x", "a"] }).correct).toBe(true);

    const fillFallback: CodePayload = {
      language: "arduino",
      mode: "fill",
      code: ["Serial.println(___);"],
      output: [],
      answer: '"Motor on"',
      answers: [],
    };
    expect(evaluateCodePuzzle(fillFallback, { filledChips: ['"Motor on"'] }).correct).toBe(true);
  });

  it("handles type mode case-sensitively while trimming outer whitespace", () => {
    const code: CodePayload = {
      language: "python",
      mode: "type",
      code: ['print("See you"‸'],
      output: ["See you"],
      answer: ")",
    };
    expect(evaluateCodePuzzle(code, { typedInput: "" }).correct).toBe(false);
    expect(evaluateCodePuzzle(code, { typedInput: " ) " }).correct).toBe(true);
    expect(evaluateCodePuzzle(code, { typedInput: "]" }).correct).toBe(false);

    const caseSensitive: CodePayload = {
      language: "arduino",
      mode: "type",
      code: ["digitalWrite(13, ‸);"],
      output: [],
      answer: "HIGH",
    };
    expect(evaluateCodePuzzle(caseSensitive, { typedInput: "high" }).correct).toBe(false);
    expect(evaluateCodePuzzle(caseSensitive, { typedInput: " HIGH " }).correct).toBe(true);
  });

  it("handles choose mode", () => {
    const code: CodePayload = {
      language: "sv",
      mode: "choose",
      code: ["module m; ___ endmodule"],
      output: [],
      options: ["z = a | b;", "assign z = a | b;", "then z = a | b;"],
      correctIndex: 1,
    };
    expect(evaluateCodePuzzle(code, { selectedOption: null }).correct).toBe(false);
    expect(evaluateCodePuzzle(code, { selectedOption: 0 }).correct).toBe(false);
    expect(evaluateCodePuzzle(code, { selectedOption: 1 }).correct).toBe(true);
  });
});

describe("tokenizeCodeLine", () => {
  it("tokenizes Python lines and preserves exact text", () => {
    const line = 'def greet(n): return print("Hi", 42) # comment';
    const tokens = tokenizeCodeLine(line, "python");
    expect(tokens.map((t) => t.text).join("")).toBe(line);
    expect(tokens).toContainEqual({ text: "def", kind: "keyword" });
    expect(tokens).toContainEqual({ text: "print", kind: "type" });
    expect(tokens).toContainEqual({ text: '"Hi"', kind: "string" });
    expect(tokens).toContainEqual({ text: "42", kind: "number" });
    expect(tokens).toContainEqual({ text: "# comment", kind: "comment" });
  });

  it("tokenizes Arduino C++ lines and preserves exact text", () => {
    const line = 'void loop() { Serial.println("LED on"); delay(500); } // blink';
    const tokens = tokenizeCodeLine(line, "arduino");
    expect(tokens.map((t) => t.text).join("")).toBe(line);
    expect(tokens).toContainEqual({ text: "void", kind: "type" });
    expect(tokens).toContainEqual({ text: "Serial", kind: "type" });
    expect(tokens).toContainEqual({ text: '"LED on"', kind: "string" });
    expect(tokens).toContainEqual({ text: "500", kind: "number" });
    expect(tokens).toContainEqual({ text: "// blink", kind: "comment" });
  });

  it("tokenizes SystemVerilog lines including sized literals", () => {
    const line = "  input logic [3:0] bus = 4'b1010; // nibble";
    const tokens = tokenizeCodeLine(line, "sv");
    expect(tokens.map((t) => t.text).join("")).toBe(line);
    expect(tokens).toContainEqual({ text: "input", kind: "keyword" });
    expect(tokens).toContainEqual({ text: "logic", kind: "type" });
    expect(tokens).toContainEqual({ text: "4'b1010", kind: "number" });
    expect(tokens).toContainEqual({ text: "// nibble", kind: "comment" });
  });
});
