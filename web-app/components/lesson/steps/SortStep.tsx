"use client";

import { useCallback, useEffect, useState } from "react";
import { playSfx } from "@/lib/curriculum/sfx";
import type { SortLessonStep } from "@/lib/curriculum/types";
import { SplitStepLayout } from "./SplitStepLayout";
import { isTypingInField, type StepComponentProps } from "./stepTypes";

type BucketChoice = "A" | "B";

export function SortStep({
  step,
  onAttempt,
  onAdvance,
  keyboardDisabled = false,
}: StepComponentProps<SortLessonStep>) {
  const { bucketA, bucketB, items } = step.sort;

  const [placements, setPlacements] = useState<Record<number, BucketChoice>>({});
  const [status, setStatus] = useState<"idle" | "wrong" | "correct">("idle");
  const [attempts, setAttempts] = useState<number>(0);

  useEffect(() => {
    setPlacements({});
    setStatus("idle");
    setAttempts(0);
  }, [step.index, step.prompt]);

  const unplacedIndices = items
    .map((_, idx) => idx)
    .filter((idx) => placements[idx] === undefined);
  const activeIdx = unplacedIndices.length > 0 ? unplacedIndices[0] : null;
  const allPlaced = unplacedIndices.length === 0 && items.length > 0;

  const bucketAItems = items
    .map((item, idx) => ({ item, idx }))
    .filter(({ idx }) => placements[idx] === "A");
  const bucketBItems = items
    .map((item, idx) => ({ item, idx }))
    .filter(({ idx }) => placements[idx] === "B");

  const placeActive = useCallback(
    (bucket: BucketChoice) => {
      if (status === "correct" || activeIdx === null) return;
      playSfx("tap");
      setPlacements((prev) => ({ ...prev, [activeIdx]: bucket }));
      if (status === "wrong") setStatus("idle");
    },
    [activeIdx, status],
  );

  const togglePlacedItem = useCallback(
    (idx: number) => {
      if (status === "correct") return;
      playSfx("tap");
      setPlacements((prev) => {
        const current = prev[idx];
        if (!current) return prev;
        return { ...prev, [idx]: current === "A" ? "B" : "A" };
      });
      if (status === "wrong") setStatus("idle");
    },
    [status],
  );

  const handleReset = useCallback(() => {
    if (status === "correct") return;
    playSfx("tap");
    setPlacements({});
    setStatus("idle");
  }, [status]);

  const handleCheck = useCallback(() => {
    if (!allPlaced || status === "correct") return;
    const nextAttempts = attempts + 1;
    setAttempts(nextAttempts);

    const isRight = items.every(
      (item, idx) => placements[idx] === (item.belongsToA ? "A" : "B"),
    );

    onAttempt?.(isRight, { itemCount: items.length });

    if (isRight) {
      playSfx("correct");
      setStatus("correct");
    } else {
      playSfx("wrong");
      setStatus("wrong");
    }
  }, [allPlaced, attempts, items, onAttempt, placements, status]);

  const handleContinue = useCallback(() => {
    playSfx("tap");
    onAdvance({ correct: true, attempts: Math.max(1, attempts) });
  }, [attempts, onAdvance]);

  useEffect(() => {
    if (keyboardDisabled) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingInField(event.target)) return;

      const lower = event.key.toLowerCase();
      if (status !== "correct" && activeIdx !== null) {
        if (event.key === "1" || lower === "a") {
          event.preventDefault();
          placeActive("A");
          return;
        }
        if (event.key === "2" || lower === "b") {
          event.preventDefault();
          placeActive("B");
          return;
        }
      }

      if (event.key === "Enter") {
        event.preventDefault();
        if (status === "correct") {
          handleContinue();
        } else if (allPlaced) {
          handleCheck();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    activeIdx,
    allPlaced,
    handleCheck,
    handleContinue,
    keyboardDisabled,
    placeActive,
    status,
  ]);

  const renderPlacedCard = (idx: number, label: string, bucket: BucketChoice) => {
    const item = items[idx];
    const isCorrectCard = item.belongsToA === (bucket === "A");
    const cardTone =
      status === "correct"
        ? "border-[var(--leaf)] bg-[var(--card)] text-[var(--navy)]"
        : status === "wrong" && !isCorrectCard
          ? "border-[var(--heart)] bg-[var(--heart-tint)] text-[var(--heart-dk)]"
          : "border-[var(--stroke)] bg-[var(--card)] text-[var(--navy)] hover:border-[var(--electric)]";

    return (
      <button
        key={idx}
        type="button"
        disabled={status === "correct"}
        onClick={() => togglePlacedItem(idx)}
        title={status !== "correct" ? "Click to swap bucket" : undefined}
        className={`w-full flex items-center justify-between gap-2 rounded-xl border-2 px-3 py-2 text-left text-sm font-bold shadow-[0_2px_0_var(--stroke)] transition cursor-pointer disabled:cursor-default ${cardTone}`}
      >
        <span>{label}</span>
        {status !== "correct" && (
          <span className="text-[11px] font-extrabold text-[var(--ink-soft)] shrink-0">
            ⇄
          </span>
        )}
      </button>
    );
  };

  const stage = (
    <div className="w-full flex flex-col gap-4 pt-6 h-full justify-between">
      {/* Unsorted active card deck */}
      <div className="w-full rounded-2xl border-2 border-[var(--stroke)] bg-[var(--cream)] px-5 py-4 text-center">
        {activeIdx !== null ? (
          <div className="space-y-1.5">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--ink-mid)]">
              Card {items.length - unplacedIndices.length + 1} of {items.length}
            </div>
            <div className="inline-block rounded-xl border-2 border-[var(--electric)] bg-[var(--card)] px-5 py-2.5 text-lg font-extrabold text-[var(--navy)] shadow-[0_3px_0_var(--stroke)]">
              {items[activeIdx].label}
            </div>
          </div>
        ) : (
          <div className="text-sm font-extrabold text-[var(--leaf-text)]">
            All {items.length} cards sorted! Click any placed card to swap its bucket.
          </div>
        )}
      </div>

      {/* Two Bucket Columns */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1">
        {/* Bucket A (electric tint) */}
        <div className="flex flex-col rounded-2xl border-2 border-[var(--electric)]/50 bg-[var(--electric-tint)] p-3.5 min-h-[220px]">
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="text-sm font-black text-[var(--electric-dk)]">
              {bucketA}
            </span>
            <span className="rounded-full bg-[var(--card)] px-2 py-0.5 text-xs font-extrabold text-[var(--electric-dk)] border border-[var(--electric)]/30">
              {bucketAItems.length}
            </span>
          </div>
          <div className="flex flex-col gap-2 flex-1">
            {bucketAItems.length === 0 ? (
              <div className="flex-1 flex items-center justify-center rounded-xl border-2 border-dashed border-[var(--electric)]/35 p-4 text-xs font-bold text-[var(--ink-soft)]">
                Drop cards here
              </div>
            ) : (
              bucketAItems.map(({ item, idx }) => renderPlacedCard(idx, item.label, "A"))
            )}
          </div>
        </div>

        {/* Bucket B (amber tint) */}
        <div className="flex flex-col rounded-2xl border-2 border-[var(--amber)]/60 bg-[var(--amber-tint)] p-3.5 min-h-[220px]">
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="text-sm font-black text-[var(--amber-text)]">
              {bucketB}
            </span>
            <span className="rounded-full bg-[var(--card)] px-2 py-0.5 text-xs font-extrabold text-[var(--amber-text)] border border-[var(--amber)]/40">
              {bucketBItems.length}
            </span>
          </div>
          <div className="flex flex-col gap-2 flex-1">
            {bucketBItems.length === 0 ? (
              <div className="flex-1 flex items-center justify-center rounded-xl border-2 border-dashed border-[var(--amber)]/45 p-4 text-xs font-bold text-[var(--ink-soft)]">
                Drop cards here
              </div>
            ) : (
              bucketBItems.map(({ item, idx }) => renderPlacedCard(idx, item.label, "B"))
            )}
          </div>
        </div>
      </div>
    </div>
  );

  const controls = (
    <div className="space-y-3">
      {activeIdx !== null ? (
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => placeActive("A")}
            className="w-full flex items-center justify-between gap-3 rounded-2xl border-2 border-[var(--electric)] bg-[var(--electric-tint)] px-4 py-3.5 text-left font-extrabold text-[var(--navy)] shadow-[0_3px_0_var(--electric)] transition hover:brightness-[0.98] active:translate-y-0.5 cursor-pointer"
          >
            <span className="text-[15px]">Put in {bucketA}</span>
            <span className="flex items-center gap-1 shrink-0">
              <kbd className="ohmie-kbd">1</kbd>
              <kbd className="ohmie-kbd">A</kbd>
            </span>
          </button>
          <button
            type="button"
            onClick={() => placeActive("B")}
            className="w-full flex items-center justify-between gap-3 rounded-2xl border-2 border-[var(--amber-dk)] bg-[var(--amber-tint)] px-4 py-3.5 text-left font-extrabold text-[var(--navy)] shadow-[0_3px_0_var(--amber-dk)] transition hover:brightness-[0.98] active:translate-y-0.5 cursor-pointer"
          >
            <span className="text-[15px]">Put in {bucketB}</span>
            <span className="flex items-center gap-1 shrink-0">
              <kbd className="ohmie-kbd">2</kbd>
              <kbd className="ohmie-kbd">B</kbd>
            </span>
          </button>
        </div>
      ) : (
        <div className="rounded-2xl border-2 border-[var(--stroke)] bg-[var(--cream)] p-4 text-sm font-bold text-[var(--ink-mid)]">
          Every card is placed. Click any card on the left if you want to move it to the other bucket before checking.
        </div>
      )}

      {status !== "correct" && Object.keys(placements).length > 0 && (
        <button
          type="button"
          onClick={handleReset}
          className="ohmie-btn-outline px-3.5 py-2 text-xs"
        >
          Reset Buckets
        </button>
      )}
    </div>
  );

  const feedback =
    status === "correct"
      ? {
          kind: "correct" as const,
          title: "Sorted cleanly!",
          body: step.explanation || undefined,
        }
      : status === "wrong"
        ? {
            kind: "wrong" as const,
            title: "A few cards belong in the other bucket",
            body: "Click the red cards on the left to swap them to the other column.",
          }
        : null;

  return (
    <SplitStepLayout
      stage={stage}
      stageLabel="Sort Into Buckets"
      ohmieMood={status === "correct" ? "celebrate" : status === "wrong" ? "sad" : "idle"}
      prompt={step.prompt ?? `Sort each card into ${bucketA} or ${bucketB}.`}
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
              label: status === "wrong" ? "Check Again" : "Check Buckets",
              onClick: handleCheck,
              disabled: !allPlaced,
              variant: "primary",
              shortcut: "Enter",
            }
      }
    />
  );
}

export default SortStep;
