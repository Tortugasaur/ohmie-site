import type { CodePayload } from "../curriculum/types";

export interface CodePuzzleState {
  filledChips?: (string | null)[];
  typedInput?: string;
  selectedOption?: number | null;
  hasRun?: boolean;
}

export interface CodeEvaluationResult {
  correct: boolean;
  feedback: string;
}

export type CodeTokenKind = "keyword" | "string" | "number" | "comment" | "type" | "plain";

export interface CodeToken {
  text: string;
  kind: CodeTokenKind;
}

/**
 * Counts all `___` fill-in-the-blank placeholders across a code snippet's lines.
 */
export function countFillBlanks(lines: string[]): number {
  let count = 0;
  for (const line of lines) {
    const matches = line.match(/___/g);
    if (matches) {
      count += matches.length;
    }
  }
  return count;
}

/**
 * Trims surrounding whitespace while preserving code case-sensitivity.
 */
export function normalizeCodeAnswer(input: string): string {
  return input.replace(/\r\n/g, "\n").trim();
}

function getExpectedFillAnswers(code: CodePayload): string[] {
  if (Array.isArray(code.answers) && code.answers.length > 0) {
    return code.answers;
  }
  if (typeof code.answer === "string" && code.answer.length > 0) {
    return [code.answer];
  }
  return [];
}

/**
 * Evaluates learner submission for all four `CodePayload` modes:
 * `run`, `fill`, `type`, and `choose`.
 */
export function evaluateCodePuzzle(
  code: CodePayload,
  state: CodePuzzleState,
): CodeEvaluationResult {
  switch (code.mode) {
    case "run": {
      if (state.hasRun === true) {
        return {
          correct: true,
          feedback: "Program ran cleanly. Check the output below.",
        };
      }
      return {
        correct: false,
        feedback: "Press Run to execute the code and inspect its output.",
      };
    }

    case "fill": {
      const expected = getExpectedFillAnswers(code);
      const blankCount = Math.max(expected.length, countFillBlanks(code.code));
      const filled = state.filledChips ?? [];

      if (blankCount === 0) {
        return {
          correct: true,
          feedback: "Looks good!",
        };
      }

      for (let i = 0; i < blankCount; i++) {
        const value = filled[i];
        if (value === null || value === undefined || normalizeCodeAnswer(value).length === 0) {
          return {
            correct: false,
            feedback:
              blankCount === 1
                ? "Tap a chip to fill the blank first."
                : `Fill all ${blankCount} blanks before checking.`,
          };
        }
      }

      for (let i = 0; i < expected.length; i++) {
        const actual = normalizeCodeAnswer(filled[i] ?? "");
        const target = normalizeCodeAnswer(expected[i]);
        if (actual !== target) {
          return {
            correct: false,
            feedback:
              expected.length === 1
                ? "Not quite — try a different chip in the blank."
                : `Check blank ${i + 1} and try again.`,
          };
        }
      }

      return {
        correct: true,
        feedback: "Spot on! That completes the code cleanly.",
      };
    }

    case "type": {
      const expected = normalizeCodeAnswer(code.answer ?? "");
      const actual = normalizeCodeAnswer(state.typedInput ?? "");

      if (actual.length === 0) {
        return {
          correct: false,
          feedback: "Type the missing token before checking.",
        };
      }

      if (actual === expected) {
        return {
          correct: true,
          feedback: "Exact match! Syntax looks right.",
        };
      }

      return {
        correct: false,
        feedback: "Not quite right — check the exact characters and casing.",
      };
    }

    case "choose": {
      const selected = state.selectedOption;
      if (selected === null || selected === undefined) {
        return {
          correct: false,
          feedback: "Pick an option before checking.",
        };
      }
      if (typeof code.correctIndex === "number" && selected === code.correctIndex) {
        return {
          correct: true,
          feedback: "Correct choice!",
        };
      }
      return {
        correct: false,
        feedback: "That line doesn't quite match — try another option.",
      };
    }

    default: {
      return {
        correct: Boolean(state.hasRun),
        feedback: state.hasRun ? "Done!" : "Run or complete the step to continue.",
      };
    }
  }
}

const LANGUAGE_KEYWORDS: Record<string, ReadonlySet<string>> = {
  python: new Set([
    "and",
    "as",
    "assert",
    "async",
    "await",
    "break",
    "class",
    "continue",
    "def",
    "del",
    "elif",
    "else",
    "except",
    "False",
    "finally",
    "for",
    "from",
    "global",
    "if",
    "import",
    "in",
    "is",
    "lambda",
    "None",
    "nonlocal",
    "not",
    "or",
    "pass",
    "raise",
    "return",
    "True",
    "try",
    "while",
    "with",
    "yield",
  ]),
  arduino: new Set([
    "break",
    "case",
    "const",
    "continue",
    "default",
    "do",
    "else",
    "false",
    "for",
    "HIGH",
    "if",
    "INPUT",
    "INPUT_PULLUP",
    "LOW",
    "OUTPUT",
    "return",
    "sizeof",
    "static",
    "struct",
    "switch",
    "true",
    "volatile",
    "while",
  ]),
  sv: new Set([
    "always",
    "always_comb",
    "always_ff",
    "always_latch",
    "assign",
    "begin",
    "case",
    "default",
    "else",
    "end",
    "endcase",
    "endmodule",
    "for",
    "generate",
    "if",
    "initial",
    "inout",
    "input",
    "localparam",
    "module",
    "negedge",
    "output",
    "parameter",
    "posedge",
    "return",
    "typedef",
    "while",
  ]),
};

const LANGUAGE_TYPES: Record<string, ReadonlySet<string>> = {
  python: new Set([
    "bool",
    "bytes",
    "dict",
    "float",
    "int",
    "len",
    "list",
    "print",
    "range",
    "set",
    "str",
    "tuple",
  ]),
  arduino: new Set([
    "bool",
    "boolean",
    "byte",
    "char",
    "double",
    "float",
    "int",
    "int16_t",
    "int32_t",
    "int8_t",
    "long",
    "Serial",
    "short",
    "size_t",
    "String",
    "uint16_t",
    "uint32_t",
    "uint8_t",
    "unsigned",
    "void",
  ]),
  sv: new Set([
    "bit",
    "byte",
    "enum",
    "int",
    "integer",
    "logic",
    "reg",
    "signed",
    "struct",
    "time",
    "unsigned",
    "wire",
  ]),
};

function normalizeLanguageKey(language: string): "python" | "arduino" | "sv" {
  const lower = language.trim().toLowerCase();
  if (lower === "py" || lower === "python") return "python";
  if (lower === "sv" || lower === "systemverilog" || lower === "verilog") return "sv";
  return "arduino";
}

function pushToken(tokens: CodeToken[], text: string, kind: CodeTokenKind): void {
  if (text.length === 0) return;
  const prev = tokens[tokens.length - 1];
  if (prev && prev.kind === kind) {
    prev.text += text;
  } else {
    tokens.push({ text, kind });
  }
}

/**
 * Lightweight syntax highlighter for Python, Arduino C++, and SystemVerilog.
 * Guarantees that joining all token `.text` values reproduces `line` verbatim.
 */
export function tokenizeCodeLine(line: string, language: string): CodeToken[] {
  if (line.length === 0) return [];

  const lang = normalizeLanguageKey(language);
  const keywords = LANGUAGE_KEYWORDS[lang];
  const types = LANGUAGE_TYPES[lang];
  const tokens: CodeToken[] = [];

  let i = 0;
  const n = line.length;

  while (i < n) {
    const ch = line[i];

    // Comments
    if (lang === "python" && ch === "#") {
      pushToken(tokens, line.slice(i), "comment");
      break;
    }
    if (lang !== "python" && ch === "/" && line[i + 1] === "/") {
      pushToken(tokens, line.slice(i), "comment");
      break;
    }
    if (lang !== "python" && ch === "/" && line[i + 1] === "*") {
      const end = line.indexOf("*/", i + 2);
      const stop = end === -1 ? n : end + 2;
      pushToken(tokens, line.slice(i, stop), "comment");
      i = stop;
      continue;
    }

    // SystemVerilog tick literals like '0, '1, 'b101, 'hFF
    if (lang === "sv" && ch === "'" && /[01xzXZbBdDhHoO]/.test(line[i + 1] ?? "")) {
      const svLitMatch = line.slice(i).match(/^'(?:[bBdDhHoO][0-9a-fA-FxXzZ_]+|[01xzXZ])/);
      if (svLitMatch) {
        pushToken(tokens, svLitMatch[0], "number");
        i += svLitMatch[0].length;
        continue;
      }
    }

    // Strings (double-quoted everywhere; single-quoted in python & arduino)
    if (ch === '"' || (ch === "'" && lang !== "sv")) {
      const quote = ch;
      let j = i + 1;
      while (j < n) {
        if (line[j] === "\\" && j + 1 < n) {
          j += 2;
          continue;
        }
        if (line[j] === quote) {
          j += 1;
          break;
        }
        j += 1;
      }
      pushToken(tokens, line.slice(i, j), "string");
      i = j;
      continue;
    }

    // Numbers (including SV sized literals like 4'b1010, hex 0xFF, floats)
    if (/[0-9]/.test(ch)) {
      const rest = line.slice(i);
      const numMatch =
        lang === "sv"
          ? rest.match(/^(?:\d+'[sS]?[bBdDhHoO][0-9a-fA-FxXzZ_]+|0[xXbB][0-9a-fA-F_]+|\d+(?:\.\d+)?)/)
          : rest.match(/^(?:0[xXbB][0-9a-fA-F_]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?[uUlLfF]*)/);
      if (numMatch) {
        pushToken(tokens, numMatch[0], "number");
        i += numMatch[0].length;
        continue;
      }
    }

    // Identifiers, keywords, types (leave ___ blanks as plain)
    if (/[A-Za-z_]/.test(ch)) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_]/.test(line[j])) {
        j += 1;
      }
      const word = line.slice(i, j);
      if (word === "___") {
        pushToken(tokens, word, "plain");
      } else if (keywords.has(word)) {
        pushToken(tokens, word, "keyword");
      } else if (types.has(word)) {
        pushToken(tokens, word, "type");
      } else {
        pushToken(tokens, word, "plain");
      }
      i = j;
      continue;
    }

    pushToken(tokens, ch, "plain");
    i += 1;
  }

  return tokens;
}
