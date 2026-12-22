"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { playSfx } from "@/lib/curriculum/sfx";
import type { CodeLessonStep, CodeWaveSignal } from "@/lib/curriculum/types";
import {
  countFillBlanks,
  evaluateCodePuzzle,
  tokenizeCodeLine,
  type CodeTokenKind,
} from "@/lib/lesson/codePuzzle";
import { SplitStepLayout } from "./SplitStepLayout";
import { isTypingInField, type StepComponentProps } from "./stepTypes";

const TOKEN_CLASSES: Record<CodeTokenKind, string> = {
  keyword: "text-[#7DD3FC] font-bold",
  string: "text-[#86EFAC]",
  number: "text-[#FCD34D]",
  comment: "text-[#64748B] italic",
  type: "text-[#C4B5FD] font-semibold",
  plain: "text-[#E2E8F0]",
};

function formatLanguageBadge(language: string): { label: string; defaultFile: string } {
  const lower = language.trim().toLowerCase();
  if (lower === "py" || lower === "python") {
    return { label: "Python", defaultFile: "main.py" };
  }
  if (lower === "sv" || lower === "systemverilog" || lower === "verilog") {
    return { label: "SystemVerilog", defaultFile: "design.sv" };
  }
  return { label: "Arduino C++", defaultFile: "sketch.ino" };
}

function SyntaxHighlightedText({ text, language }: { text: string; language: string }) {
  const tokens = tokenizeCodeLine(text, language);
  return (
    <>
      {tokens.map((tok, i) => (
        <span key={i} className={TOKEN_CLASSES[tok.kind]}>
          {tok.text}
        </span>
      ))}
    </>
  );
}

// ---------- Digital Timing Waveform Viewer (SystemVerilog) ----------

function DigitalWaveformViewer({
  signals,
  active,
}: {
  signals: CodeWaveSignal[];
  active: boolean;
}) {
  const maxCols = Math.max(
    1,
    ...signals.map((sig) => (Array.isArray(sig.values) ? sig.values.length : 0)),
  );
  const labelW = 74;
  const colW = Math.max(30, Math.min(46, Math.floor(380 / maxCols)));
  const rowH = 34;
  const headerH = 22;
  const padRight = 14;
  const svgW = labelW + maxCols * colW + padRight;
  const svgH = headerH + signals.length * rowH + 8;

  return (
    <div className="border-t border-slate-700/80 bg-[#0B1220] px-3.5 py-2.5">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-sky-400">
          Logic Analyzer · Timing Waveform
        </span>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${
            active
              ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
              : "bg-slate-800 text-slate-400 border border-slate-700"
          }`}
        >
          {active ? "Captured" : "Preview"}
        </span>
      </div>

      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          role="img"
          aria-label="Digital timing waveform"
          className="h-auto w-full min-w-[320px] select-none"
        >
          {/* Vertical time grid & tick headers */}
          {Array.from({ length: maxCols }, (_, c) => {
            const x = labelW + c * colW;
            return (
              <g key={c}>
                <line
                  x1={x}
                  y1={headerH}
                  x2={x}
                  y2={svgH - 4}
                  stroke="#1E293B"
                  strokeWidth={1}
                  strokeDasharray="2 3"
                />
                <text
                  x={x + colW / 2}
                  y={14}
                  textAnchor="middle"
                  fontSize={9}
                  fontWeight={700}
                  fill="#64748B"
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                >
                  t{c}
                </text>
              </g>
            );
          })}

          {/* Signal rows */}
          {signals.map((sig, rowIdx) => {
            const rowTop = headerH + rowIdx * rowH;
            const yHigh = rowTop + 7;
            const yLow = rowTop + rowH - 7;
            const yMid = (yHigh + yLow) / 2;
            const vals = (sig.values ?? []).map((v) => String(v));
            const isBus = Boolean(sig.bus);
            const strokeColor = active
              ? rowIdx === 0 && sig.name.toLowerCase().includes("clk")
                ? "#38BDF8"
                : "#4ADE80"
              : "#64748B";

            // Build 1-bit waveform segments
            let stepPath = "";
            if (!isBus && vals.length > 0) {
              const parts: string[] = [];
              let prevY: number | null = null;
              for (let c = 0; c < vals.length; c++) {
                const raw = vals[c].toLowerCase();
                const x0 = labelW + c * colW;
                const x1 = x0 + colW;
                const y = raw === "1" ? yHigh : raw === "0" ? yLow : yMid;
                if (prevY === null) {
                  parts.push(`M ${x0} ${y}`);
                } else if (prevY !== y) {
                  parts.push(`L ${x0} ${y}`);
                }
                parts.push(`L ${x1} ${y}`);
                prevY = y;
              }
              stepPath = parts.join(" ");
            }

            // Build merged multi-bit bus runs
            const busRuns: { start: number; end: number; val: string }[] = [];
            if (isBus && vals.length > 0) {
              let runStart = 0;
              for (let c = 1; c <= vals.length; c++) {
                if (c === vals.length || vals[c] !== vals[runStart]) {
                  busRuns.push({ start: runStart, end: c, val: vals[runStart] });
                  runStart = c;
                }
              }
            }

            return (
              <g key={`${sig.name}-${rowIdx}`}>
                {/* Subtle alternating row background */}
                {rowIdx % 2 === 1 && (
                  <rect
                    x={0}
                    y={rowTop}
                    width={svgW}
                    height={rowH}
                    fill="#0F172A"
                    fillOpacity={0.6}
                  />
                )}

                {/* Signal name */}
                <text
                  x={labelW - 8}
                  y={yMid + 3}
                  textAnchor="end"
                  fontSize={10.5}
                  fontWeight={800}
                  fill={active ? "#E2E8F0" : "#94A3B8"}
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                >
                  {sig.name}
                </text>

                {!isBus ? (
                  <g>
                    <path
                      d={stepPath}
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth={2}
                      strokeLinejoin="miter"
                    />
                    {vals.map((val, c) => {
                      const raw = val.toLowerCase();
                      if (raw === "0" || raw === "1") return null;
                      const x0 = labelW + c * colW;
                      return (
                        <rect
                          key={c}
                          x={x0 + 1}
                          y={yHigh}
                          width={colW - 2}
                          height={yLow - yHigh}
                          fill="#F59E0B"
                          fillOpacity={0.22}
                          stroke="#F59E0B"
                          strokeWidth={1}
                          strokeDasharray="2 2"
                        />
                      );
                    })}
                  </g>
                ) : (
                  <g>
                    {busRuns.map((run, rIdx) => {
                      const x0 = labelW + run.start * colW;
                      const x1 = labelW + run.end * colW;
                      const bevel = Math.min(5, (x1 - x0) / 4);
                      const isUnknown = run.val.toLowerCase() === "x" || run.val.toLowerCase() === "z";
                      const poly = [
                        `${x0},${yMid}`,
                        `${x0 + bevel},${yHigh}`,
                        `${x1 - bevel},${yHigh}`,
                        `${x1},${yMid}`,
                        `${x1 - bevel},${yLow}`,
                        `${x0 + bevel},${yLow}`,
                      ].join(" ");

                      return (
                        <g key={rIdx}>
                          <polygon
                            points={poly}
                            fill={
                              isUnknown
                                ? "#7C2D12"
                                : active
                                  ? "#1E3A5F"
                                  : "#1E293B"
                            }
                            fillOpacity={0.8}
                            stroke={
                              isUnknown
                                ? "#F59E0B"
                                : active
                                  ? "#38BDF8"
                                  : "#64748B"
                            }
                            strokeWidth={1.6}
                          />
                          <text
                            x={(x0 + x1) / 2}
                            y={yMid + 3.5}
                            textAnchor="middle"
                            fontSize={10}
                            fontWeight={800}
                            fill={isUnknown ? "#FCD34D" : "#F8FAFC"}
                            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                          >
                            {run.val}
                          </text>
                        </g>
                      );
                    })}
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

// ---------- Main CodePuzzleStep Component ----------

export function CodePuzzleStep({
  step,
  onAttempt,
  onAdvance,
  keyboardDisabled = false,
}: StepComponentProps<CodeLessonStep>) {
  const { code } = step;
  const lines = code.code ?? [];
  const mode = code.mode;
  const langMeta = formatLanguageBadge(code.language);
  const fileName = code.fileName || langMeta.defaultFile;
  const consoleName = code.consoleName || "console";
  const blankCount = useMemo(() => {
    const fromCode = countFillBlanks(lines);
    const fromAnswers = Array.isArray(code.answers) ? code.answers.length : 0;
    return Math.max(fromCode, fromAnswers, code.answer && mode === "fill" ? 1 : 0);
  }, [code.answer, code.answers, lines, mode]);

  const [filledChips, setFilledChips] = useState<(string | null)[]>(() =>
    Array.from({ length: blankCount }, () => null),
  );
  const [activeBlankIdx, setActiveBlankIdx] = useState<number>(0);
  const [typedInput, setTypedInput] = useState<string>("");
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [status, setStatus] = useState<"idle" | "wrong" | "correct">("idle");
  const [feedbackMsg, setFeedbackMsg] = useState<string>("");
  const [attempts, setAttempts] = useState<number>(0);

  const typeInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setFilledChips(Array.from({ length: blankCount }, () => null));
    setActiveBlankIdx(0);
    setTypedInput("");
    setSelectedOption(null);
    setStatus("idle");
    setFeedbackMsg("");
    setAttempts(0);
  }, [step.index, step.prompt, blankCount]);

  // Autofocus inline type input on type mode
  useEffect(() => {
    if (mode === "type" && status !== "correct") {
      typeInputRef.current?.focus();
    }
  }, [mode, status, step.index]);

  const handleChipClick = useCallback(
    (chip: string) => {
      if (status === "correct" || mode !== "fill") return;
      playSfx("tap");
      setFilledChips((prev) => {
        const next = [...prev];
        let targetIdx = activeBlankIdx;
        if (targetIdx < 0 || targetIdx >= blankCount || next[targetIdx] !== null) {
          const firstEmpty = next.findIndex((v) => v === null);
          targetIdx = firstEmpty !== -1 ? firstEmpty : Math.max(0, Math.min(activeBlankIdx, blankCount - 1));
        }
        next[targetIdx] = chip;
        const nextEmpty = next.findIndex((v) => v === null);
        setActiveBlankIdx(nextEmpty !== -1 ? nextEmpty : targetIdx);
        return next;
      });
      if (status === "wrong") setStatus("idle");
    },
    [activeBlankIdx, blankCount, mode, status],
  );

  const handleBlankClick = useCallback(
    (blankIdx: number) => {
      if (status === "correct" || mode !== "fill") return;
      playSfx("tap");
      setFilledChips((prev) => {
        const next = [...prev];
        if (next[blankIdx] !== null) {
          next[blankIdx] = null;
        }
        return next;
      });
      setActiveBlankIdx(blankIdx);
      if (status === "wrong") setStatus("idle");
    },
    [mode, status],
  );

  const handleKeyInsert = useCallback(
    (token: string) => {
      if (status === "correct" || mode !== "type") return;
      playSfx("tap");
      setTypedInput((prev) => prev + token);
      if (status === "wrong") setStatus("idle");
      typeInputRef.current?.focus();
    },
    [mode, status],
  );

  const handleSelectOption = useCallback(
    (idx: number) => {
      if (status === "correct" || mode !== "choose") return;
      const opts = code.options ?? [];
      if (idx < 0 || idx >= opts.length) return;
      playSfx("tap");
      setSelectedOption(idx);
      if (status === "wrong") setStatus("idle");
    },
    [code.options, mode, status],
  );

  const handleSubmit = useCallback(() => {
    if (status === "correct") return;

    const evalResult = evaluateCodePuzzle(code, {
      filledChips,
      typedInput,
      selectedOption,
      hasRun: mode === "run",
    });

    const nextAttempts = attempts + 1;
    setAttempts(nextAttempts);
    setFeedbackMsg(evalResult.feedback);

    onAttempt?.(evalResult.correct, {
      mode,
      language: code.language,
    });

    if (evalResult.correct) {
      playSfx("correct");
      setStatus("correct");
    } else {
      playSfx("wrong");
      setStatus("wrong");
    }
  }, [attempts, code, filledChips, mode, onAttempt, selectedOption, status, typedInput]);

  const handleContinue = useCallback(() => {
    playSfx("tap");
    onAdvance({ correct: true, attempts: Math.max(1, attempts) });
  }, [attempts, onAdvance]);

  const canSubmit = (() => {
    if (status === "correct") return true;
    switch (mode) {
      case "run":
        return true;
      case "fill":
        return blankCount === 0 || filledChips.every((v) => v !== null && v.trim().length > 0);
      case "type":
        return typedInput.trim().length > 0;
      case "choose":
        return selectedOption !== null;
      default:
        return true;
    }
  })();

  useEffect(() => {
    if (keyboardDisabled) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingInField(event.target)) return;

      if (status !== "correct" && event.key >= "1" && event.key <= "9") {
        const idx = Number(event.key) - 1;
        if (mode === "choose" && code.options && idx < code.options.length) {
          event.preventDefault();
          handleSelectOption(idx);
          return;
        }
        if (mode === "fill" && code.chips && idx < code.chips.length) {
          event.preventDefault();
          handleChipClick(code.chips[idx]);
          return;
        }
      }

      if (event.key === "Enter") {
        event.preventDefault();
        if (status === "correct") {
          handleContinue();
        } else if (canSubmit) {
          handleSubmit();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    canSubmit,
    code.chips,
    code.options,
    handleChipClick,
    handleContinue,
    handleSelectOption,
    handleSubmit,
    keyboardDisabled,
    mode,
    status,
  ]);

  const hasCaretInCode = mode === "type" && lines.some((l) => l.includes("‸"));
  const hasWave = Array.isArray(code.wave) && code.wave.length > 0;
  const showWave = hasWave && (status === "correct" || code.pane === "waveform" || mode === "choose");
  const showTerminalOutput =
    status === "correct" && Array.isArray(code.output) && code.output.length > 0;

  // Render code editor lines with inline blanks / caret input
  let runningBlankCounter = 0;

  const renderCodeLine = (line: string, lineIdx: number) => {
    if (mode === "fill" && line.includes("___")) {
      const segments = line.split("___");
      return (
        <span className="whitespace-pre">
          {segments.map((seg, segIdx) => {
            const currentBlank = segIdx < segments.length - 1 ? runningBlankCounter++ : -1;
            const filledVal = currentBlank >= 0 ? filledChips[currentBlank] : null;
            const isActive = currentBlank === activeBlankIdx && status !== "correct";
            return (
              <span key={segIdx}>
                <SyntaxHighlightedText text={seg} language={code.language} />
                {currentBlank >= 0 && (
                  <button
                    type="button"
                    onClick={() => handleBlankClick(currentBlank)}
                    disabled={status === "correct"}
                    aria-label={
                      filledVal
                        ? `Blank ${currentBlank + 1}: ${filledVal}. Click to clear.`
                        : `Blank ${currentBlank + 1}: empty`
                    }
                    className={`mx-1 inline-flex min-w-[60px] items-center justify-center rounded-md border px-2 py-0.5 font-mono text-[13px] font-bold transition cursor-pointer disabled:cursor-default ${
                      status === "correct"
                        ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                        : status === "wrong"
                          ? "border-rose-400 bg-rose-500/20 text-rose-200"
                          : filledVal
                            ? "border-sky-400 bg-sky-500/25 text-sky-100 hover:bg-sky-500/35"
                            : isActive
                              ? "border-amber-400 bg-amber-500/20 text-amber-200 ring-2 ring-amber-400/30"
                              : "border-dashed border-slate-500 bg-slate-800/80 text-slate-400 hover:border-sky-400"
                    }`}
                  >
                    {filledVal ?? "___"}
                  </button>
                )}
              </span>
            );
          })}
        </span>
      );
    }

    if (mode === "type" && line.includes("‸")) {
      const caretIdx = line.indexOf("‸");
      const before = line.slice(0, caretIdx);
      const after = line.slice(caretIdx + 1);
      const inputW = Math.max(4, Math.min(26, Math.max(typedInput.length, (code.answer ?? "").length) + 2));

      return (
        <span className="whitespace-pre inline-flex flex-wrap items-center">
          <SyntaxHighlightedText text={before} language={code.language} />
          <input
            ref={typeInputRef}
            type="text"
            value={typedInput}
            disabled={status === "correct"}
            onChange={(e) => {
              setTypedInput(e.target.value);
              if (status === "wrong") setStatus("idle");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (status === "correct") {
                  handleContinue();
                } else if (typedInput.trim().length > 0) {
                  handleSubmit();
                }
              }
            }}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            aria-label="Type the missing code"
            style={{ width: `${inputW}ch` }}
            className={`mx-0.5 rounded-md border px-2 py-0.5 font-mono text-[13.5px] font-bold outline-none transition ${
              status === "correct"
                ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                : status === "wrong"
                  ? "border-rose-400 bg-rose-500/20 text-rose-100"
                  : "border-sky-400 bg-slate-800 text-white focus:ring-2 focus:ring-sky-400/50"
            }`}
          />
          <SyntaxHighlightedText text={after} language={code.language} />
        </span>
      );
    }

    if (mode === "choose" && line.includes("___")) {
      const segments = line.split("___");
      const chosenPreview =
        selectedOption !== null ? code.options?.[selectedOption] : null;
      return (
        <span className="whitespace-pre">
          {segments.map((seg, segIdx) => (
            <span key={segIdx}>
              <SyntaxHighlightedText text={seg} language={code.language} />
              {segIdx < segments.length - 1 && (
                <span
                  className={`mx-1 inline-block rounded-md border px-2 py-0.5 font-mono text-[13px] font-bold ${
                    status === "correct"
                      ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                      : chosenPreview
                        ? "border-sky-400 bg-sky-500/25 text-sky-100"
                        : "border-dashed border-amber-400/70 bg-amber-500/10 text-amber-300"
                  }`}
                >
                  {chosenPreview ?? "___"}
                </span>
              )}
            </span>
          ))}
        </span>
      );
    }

    return (
      <span className="whitespace-pre">
        {line.length > 0 ? (
          <SyntaxHighlightedText text={line} language={code.language} />
        ) : (
          "\u00A0"
        )}
      </span>
    );
  };

  // Left 60% Dark IDE Bench Stage
  const stage = (
    <div className="w-full max-w-[680px] flex-1 flex flex-col justify-center pt-8 pb-2">
      <div className="w-full min-h-[380px] overflow-hidden rounded-2xl border-2 border-slate-700 bg-[#0F172A] text-slate-100 shadow-lg flex flex-col">
        {/* IDE Title Bar */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-700/80 bg-[#162033] px-4 py-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500/90" />
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400/90" />
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/90" />
            </div>
            <span className="font-mono text-xs font-bold text-slate-200 truncate">
              {fileName}
            </span>
            {code.tab && (
              <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-slate-300 border border-slate-700">
                {code.tab}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {code.pane && (
              <span className="rounded-full bg-indigo-500/20 border border-indigo-400/35 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-indigo-300">
                {code.pane}
              </span>
            )}
            <span className="rounded-full bg-sky-500/15 border border-sky-400/35 px-2.5 py-0.5 text-[10.5px] font-extrabold tracking-wide text-sky-300">
              {langMeta.label}
            </span>
          </div>
        </div>

        {/* Code Editor Body */}
        {lines.length > 0 ? (
          <div className="flex-1 overflow-x-auto px-5 py-5 font-mono text-[14px] leading-7">
            {lines.map((line, idx) => (
              <div key={idx} className="flex items-baseline gap-4">
                <span
                  aria-hidden="true"
                  className="w-6 shrink-0 select-none text-right text-xs font-semibold text-slate-500"
                >
                  {idx + 1}
                </span>
                <div className="flex-1 min-w-0">{renderCodeLine(line, idx)}</div>
              </div>
            ))}

            {/* Fallback inline input if type mode had no ‸ caret marker */}
            {mode === "type" && !hasCaretInCode && (
              <div className="mt-3 flex items-center gap-4 border-t border-slate-800 pt-3">
                <span className="w-6 shrink-0 text-right text-xs font-semibold text-sky-400">
                  ›
                </span>
                <input
                  ref={typeInputRef}
                  type="text"
                  value={typedInput}
                  disabled={status === "correct"}
                  onChange={(e) => {
                    setTypedInput(e.target.value);
                    if (status === "wrong") setStatus("idle");
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (status === "correct") handleContinue();
                      else if (typedInput.trim().length > 0) handleSubmit();
                    }
                  }}
                  placeholder="Type your answer…"
                  spellCheck={false}
                  autoCapitalize="off"
                  autoComplete="off"
                  autoCorrect="off"
                  className="flex-1 rounded-lg border border-sky-400/70 bg-slate-800 px-3 py-1.5 font-mono text-sm font-bold text-white outline-none focus:ring-2 focus:ring-sky-400/50"
                />
              </div>
            )}
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center px-5 py-10 text-center font-mono text-xs text-slate-400">
            {selectedOption !== null && code.options?.[selectedOption] ? (
              <div className="inline-block rounded-xl border border-sky-400/50 bg-slate-900 px-4 py-3 text-sm font-bold text-sky-200">
                <SyntaxHighlightedText
                  text={code.options[selectedOption]}
                  language={code.language}
                />
              </div>
            ) : (
              <span>Select the matching code line on the right to preview it here.</span>
            )}
          </div>
        )}

        {/* Digital Timing Waveform Viewer (SystemVerilog) */}
        {showWave && code.wave && (
          <DigitalWaveformViewer signals={code.wave} active={status === "correct"} />
        )}

        {/* Terminal Output Panel */}
        <div className="border-t border-slate-700/80 bg-[#090F1A] px-5 py-4 min-h-[88px]">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="font-mono text-[10.5px] font-extrabold uppercase tracking-wider text-slate-400">
              {consoleName}
            </span>
            {showTerminalOutput && (
              <span className="font-mono text-[10px] font-bold text-emerald-400">
                exit 0
              </span>
            )}
          </div>

          {showTerminalOutput ? (
            <div className="space-y-1 font-mono text-[12.5px] leading-5 text-emerald-300">
              {code.output.map((outLine, i) => (
                <div key={i} className="flex items-start gap-2">
                  <span className="select-none text-emerald-500">›</span>
                  <span className="whitespace-pre-wrap break-all">{outLine}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="font-mono text-xs text-slate-500">
              {status === "correct"
                ? "✓ Executed with no errors."
                : "Run or check your code to inspect output…"}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  // Right 40% Controls by Mode
  const controls = (() => {
    if (mode === "run") {
      return (
        <div className="rounded-2xl border-2 border-[var(--stroke)] bg-[var(--cream)] p-4 text-sm font-bold text-[var(--ink-mid)] leading-relaxed">
          Read through <code className="font-mono text-[var(--navy)]">{fileName}</code> on the left, then run it to inspect the {hasWave ? "waveform and " : ""}{consoleName} output.
        </div>
      );
    }

    if (mode === "fill") {
      const chips = code.chips ?? [];
      return (
        <div className="space-y-3">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--ink-mid)]">
            {blankCount > 1
              ? `Pick chips to fill all ${blankCount} blanks (click a filled blank to clear)`
              : "Pick a chip to fill the blank"}
          </p>
          <div className="flex flex-wrap gap-2">
            {chips.map((chip, idx) => (
              <button
                key={`${chip}-${idx}`}
                type="button"
                disabled={status === "correct"}
                onClick={() => handleChipClick(chip)}
                className="inline-flex items-center gap-2 rounded-xl border-2 border-[var(--stroke)] bg-[var(--card)] px-3.5 py-2.5 font-mono text-[13.5px] font-bold text-[var(--navy)] shadow-[0_3px_0_var(--stroke)] transition hover:border-[var(--electric)] hover:bg-[var(--electric-tint)] active:translate-y-0.5 cursor-pointer disabled:opacity-55 disabled:cursor-default"
              >
                <kbd className="ohmie-kbd font-sans">{idx + 1}</kbd>
                <span>{chip}</span>
              </button>
            ))}
          </div>
          {status !== "correct" && filledChips.some((v) => v !== null) && (
            <button
              type="button"
              onClick={() => {
                playSfx("tap");
                setFilledChips(Array.from({ length: blankCount }, () => null));
                setActiveBlankIdx(0);
                setStatus("idle");
              }}
              className="ohmie-btn-outline px-3 py-1.5 text-xs"
            >
              Clear Blanks
            </button>
          )}
        </div>
      );
    }

    if (mode === "type") {
      const keys = code.keys ?? [];
      return (
        <div className="space-y-3">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--ink-mid)]">
            Type directly in the editor or use quick keys below
          </p>
          {keys.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {keys.map((keyToken, idx) => (
                <button
                  key={`${keyToken}-${idx}`}
                  type="button"
                  disabled={status === "correct"}
                  onClick={() => handleKeyInsert(keyToken)}
                  className="min-w-[44px] rounded-xl border-2 border-[var(--stroke)] bg-[var(--card)] px-3 py-2 font-mono text-sm font-black text-[var(--navy)] shadow-[0_3px_0_var(--stroke)] transition hover:border-[var(--electric)] hover:bg-[var(--electric-tint)] active:translate-y-0.5 cursor-pointer disabled:opacity-50"
                >
                  {keyToken}
                </button>
              ))}
              {status !== "correct" && typedInput.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    playSfx("tap");
                    setTypedInput((prev) => prev.slice(0, -1));
                    typeInputRef.current?.focus();
                  }}
                  aria-label="Backspace"
                  className="rounded-xl border-2 border-[var(--stroke)] bg-[var(--cream)] px-3 py-2 text-xs font-extrabold text-[var(--ink-mid)] hover:border-[var(--heart)] cursor-pointer"
                >
                  ⌫
                </button>
              )}
            </div>
          )}
        </div>
      );
    }

    // choose mode
    const options = code.options ?? [];
    return (
      <div className="flex flex-col gap-2.5" role="radiogroup" aria-label="Code choices">
        {options.map((opt, idx) => {
          const isSelected = selectedOption === idx;
          const style =
            status === "correct" && idx === code.correctIndex
              ? "border-[var(--leaf)] bg-[var(--leaf-tint)] text-[var(--navy)] shadow-[0_3px_0_var(--leaf)]"
              : status === "wrong" && isSelected
                ? "border-[var(--heart)] bg-[var(--heart-tint)] text-[var(--navy)] shadow-[0_3px_0_var(--heart)]"
                : isSelected
                  ? "border-[var(--electric)] bg-[var(--electric-tint)] text-[var(--navy)] shadow-[0_3px_0_var(--electric)]"
                  : "border-[var(--stroke)] bg-[var(--card)] text-[var(--navy)] shadow-[0_3px_0_var(--stroke)] hover:border-[var(--electric)]";

          return (
            <button
              key={idx}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={status === "correct"}
              onClick={() => handleSelectOption(idx)}
              className={`w-full flex items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left transition cursor-pointer disabled:cursor-default ${style}`}
            >
              <kbd className="ohmie-kbd shrink-0">{idx + 1}</kbd>
              <code className="font-mono text-[13.5px] font-bold break-words">
                {opt}
              </code>
            </button>
          );
        })}
      </div>
    );
  })();

  const feedback =
    status === "correct"
      ? {
          kind: "correct" as const,
          title: mode === "run" ? "Code ran cleanly!" : "Compiled & verified!",
          body: step.explanation || feedbackMsg || undefined,
        }
      : status === "wrong"
        ? {
            kind: "wrong" as const,
            title: "Not quite right yet",
            body: feedbackMsg || "Double-check the syntax and try again.",
          }
        : null;

  return (
    <SplitStepLayout
      stage={stage}
      stageLabel={`${langMeta.label} Lab`}
      ohmieMood={status === "correct" ? "celebrate" : status === "wrong" ? "sad" : "idle"}
      prompt={step.prompt ?? "Inspect the code and complete the task."}
      controls={controls}
      feedback={feedback}
      primaryAction={
        status === "correct"
          ? {
              label: "Continue",
              onClick: handleContinue,
              variant: "leaf",
              shortcut: "Enter",
            }
          : {
              label: mode === "run" ? "Run Code" : "Run & Check",
              onClick: handleSubmit,
              disabled: !canSubmit,
              variant: mode === "run" ? "leaf" : "primary",
              shortcut: "Enter",
            }
      }
    />
  );
}

export default CodePuzzleStep;
