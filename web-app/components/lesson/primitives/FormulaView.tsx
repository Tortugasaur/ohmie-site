"use client";

import "katex/dist/katex.min.css";
import katex from "katex";
import { useMemo } from "react";
import type { FormulaPayload } from "../../../lib/curriculum/types";

export interface FormulaViewProps {
  formula: FormulaPayload;
  displayMode?: boolean;
  className?: string;
}

export default function FormulaView({
  formula,
  displayMode = false,
  className = "",
}: FormulaViewProps) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(formula.latex, {
        throwOnError: false,
        displayMode,
        strict: "ignore",
      });
    } catch {
      return formula.latex;
    }
  }, [formula.latex, displayMode]);

  const accessibleText = formula.spoken?.trim() || formula.latex;
  const Wrapper = displayMode ? "div" : "span";

  return (
    <Wrapper
      role="math"
      aria-label={accessibleText}
      className={`ohmie-formula ${displayMode ? "block overflow-x-auto py-1 text-center" : "inline-block align-middle"} ${className}`.trim()}
    >
      <span className="sr-only">{accessibleText}</span>
      <span
        aria-hidden="true"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </Wrapper>
  );
}
