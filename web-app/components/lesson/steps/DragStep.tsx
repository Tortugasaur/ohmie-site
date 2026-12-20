"use client";

import { useCallback, useEffect, useState } from "react";
import SchematicRenderer from "@/components/lesson/primitives/SchematicRenderer";
import { playSfx } from "@/lib/curriculum/sfx";
import type { DragLessonStep } from "@/lib/curriculum/types";
import { SplitStepLayout } from "./SplitStepLayout";
import { isTypingInField, type StepComponentProps } from "./stepTypes";

export function DragStep({
  step,
  onAttempt,
  onAdvance,
  keyboardDisabled = false,
}: StepComponentProps<DragLessonStep>) {
  const slots = step.drag.slots ?? [];
  const chips = step.drag.chips ?? [];

  // Map slot.id -> chip index in `chips`
  const [slotToChip, setSlotToChip] = useState<Record<string, number>>({});
  const [activeChipIdx, setActiveChipIdx] = useState<number | null>(null);
  const [draggingChipIdx, setDraggingChipIdx] = useState<number | null>(null);
  const [dragOverSlotId, setDragOverSlotId] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "wrong" | "correct">("idle");
  const [attempts, setAttempts] = useState<number>(0);

  useEffect(() => {
    setSlotToChip({});
    setActiveChipIdx(null);
    setDraggingChipIdx(null);
    setDragOverSlotId(null);
    setStatus("idle");
    setAttempts(0);
  }, [step.index, step.prompt, step.schematic]);

  const placedChipIndices = new Set(Object.values(slotToChip));
  const allSlotsFilled =
    slots.length > 0 && slots.every((slot) => slotToChip[slot.id] !== undefined);

  const placeChipInSlot = useCallback(
    (chipIdx: number, slotId: string) => {
      if (status === "correct") return;
      if (chipIdx < 0 || chipIdx >= chips.length) return;
      playSfx("tap");
      setSlotToChip((prev) => {
        const next: Record<string, number> = {};
        for (const [k, v] of Object.entries(prev)) {
          if (v !== chipIdx) next[k] = v;
        }
        next[slotId] = chipIdx;
        return next;
      });
      setActiveChipIdx(null);
      if (status === "wrong") setStatus("idle");
    },
    [chips.length, status],
  );

  const removeChipFromSlot = useCallback(
    (slotId: string) => {
      if (status === "correct") return;
      if (slotToChip[slotId] === undefined) return;
      playSfx("tap");
      setSlotToChip((prev) => {
        const next = { ...prev };
        delete next[slotId];
        return next;
      });
      if (status === "wrong") setStatus("idle");
    },
    [slotToChip, status],
  );

  const handleSlotClick = useCallback(
    (slotId: string) => {
      if (status === "correct") return;
      if (activeChipIdx !== null) {
        placeChipInSlot(activeChipIdx, slotId);
      } else if (slotToChip[slotId] !== undefined) {
        removeChipFromSlot(slotId);
      }
    },
    [activeChipIdx, placeChipInSlot, removeChipFromSlot, slotToChip, status],
  );

  const handleChipClick = useCallback(
    (chipIdx: number) => {
      if (status === "correct") return;
      if (placedChipIndices.has(chipIdx)) return;
      playSfx("tap");

      // If toggled off
      if (activeChipIdx === chipIdx) {
        setActiveChipIdx(null);
        return;
      }

      // If only one empty slot remains, place immediately for snappy UX
      const emptySlots = slots.filter((s) => slotToChip[s.id] === undefined);
      if (emptySlots.length === 1) {
        placeChipInSlot(chipIdx, emptySlots[0].id);
        return;
      }

      setActiveChipIdx(chipIdx);
    },
    [activeChipIdx, placeChipInSlot, placedChipIndices, slotToChip, slots, status],
  );

  const handleClear = useCallback(() => {
    if (status === "correct") return;
    playSfx("tap");
    setSlotToChip({});
    setActiveChipIdx(null);
    setStatus("idle");
  }, [status]);

  const handleCheck = useCallback(() => {
    if (!allSlotsFilled || status === "correct") return;
    const nextAttempts = attempts + 1;
    setAttempts(nextAttempts);

    // Every non-empty slot must hold a chip whose slotID matches slot.id.
    // Distractor chips (chip.slotID === "") stay unused in the tray.
    const isRight = slots.every((slot) => {
      const chipIdx = slotToChip[slot.id];
      if (chipIdx === undefined) return false;
      const chip = chips[chipIdx];
      return Boolean(chip && chip.slotID !== "" && chip.slotID === slot.id);
    });

    onAttempt?.(isRight, {
      slotCount: slots.length,
      chipCount: chips.length,
    });

    if (isRight) {
      playSfx("correct");
      setStatus("correct");
    } else {
      playSfx("wrong");
      setStatus("wrong");
    }
  }, [allSlotsFilled, attempts, chips, onAttempt, slotToChip, slots, status]);

  const handleContinue = useCallback(() => {
    playSfx("tap");
    onAdvance({ correct: true, attempts: Math.max(1, attempts) });
  }, [attempts, onAdvance]);

  useEffect(() => {
    if (keyboardDisabled) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingInField(event.target)) return;

      if (status !== "correct" && event.key >= "1" && event.key <= "9") {
        const idx = Number(event.key) - 1;
        if (idx < chips.length && !placedChipIndices.has(idx)) {
          event.preventDefault();
          // Place directly into first empty slot when pressing number key
          const firstEmpty = slots.find((s) => slotToChip[s.id] === undefined);
          if (firstEmpty) {
            placeChipInSlot(idx, firstEmpty.id);
          } else {
            setActiveChipIdx(idx);
          }
        }
        return;
      }

      if (event.key === "Enter") {
        event.preventDefault();
        if (status === "correct") {
          handleContinue();
        } else if (allSlotsFilled) {
          handleCheck();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    allSlotsFilled,
    chips.length,
    handleCheck,
    handleContinue,
    keyboardDisabled,
    placeChipInSlot,
    placedChipIndices,
    slotToChip,
    slots,
    status,
  ]);

  const stage = (
    <div className="w-full max-w-[580px] pt-4">
      <SchematicRenderer name={step.schematic ?? ""}>
        {slots.map((slot) => {
          const placedIdx = slotToChip[slot.id];
          const placedChip = placedIdx !== undefined ? chips[placedIdx] : null;
          const isDragOver = dragOverSlotId === slot.id;
          const isCorrectSlot =
            status === "correct" ||
            (status === "wrong" &&
              placedChip !== null &&
              placedChip.slotID === slot.id);
          const isWrongSlot =
            status === "wrong" &&
            placedChip !== null &&
            placedChip.slotID !== slot.id;

          const labelText = placedChip ? placedChip.label : slot.hint || "?";
          const boxW = Math.max(66, Math.min(112, labelText.length * 6.5 + 22));
          const boxH = 26;

          const fill =
            status === "correct"
              ? "#EEFBE2"
              : isWrongSlot
                ? "#FFECEC"
                : isDragOver
                  ? "#EAF6FD"
                  : placedChip
                    ? "#EAF6FD"
                    : activeChipIdx !== null
                      ? "#FFF4DC"
                      : "#FFFFFF";

          const stroke =
            status === "correct" || isCorrectSlot
              ? "#58CC02"
              : isWrongSlot
                ? "#FF4B4B"
                : isDragOver || placedChip
                  ? "#2EA8E6"
                  : activeChipIdx !== null
                    ? "#FFB020"
                    : "#91887C";

          const textColor =
            status === "correct"
              ? "#2F7A00"
              : isWrongSlot
                ? "#C92A2A"
                : placedChip
                  ? "#136A97"
                  : "#6B6257";

          return (
            <g
              key={slot.id}
              transform={`translate(${slot.x}, ${slot.y})`}
              role="button"
              tabIndex={status === "correct" ? -1 : 0}
              aria-label={
                placedChip
                  ? `Slot ${slot.id}: ${placedChip.label}. Click to remove.`
                  : `Empty slot ${slot.id}`
              }
              onClick={() => handleSlotClick(slot.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  handleSlotClick(slot.id);
                }
              }}
              onDragOver={(e) => {
                if (status === "correct") return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                if (dragOverSlotId !== slot.id) setDragOverSlotId(slot.id);
              }}
              onDragLeave={() => {
                if (dragOverSlotId === slot.id) setDragOverSlotId(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverSlotId(null);
                const raw = e.dataTransfer.getData("text/plain");
                const chipIdx =
                  draggingChipIdx !== null ? draggingChipIdx : Number(raw);
                if (Number.isInteger(chipIdx) && chipIdx >= 0 && chipIdx < chips.length) {
                  placeChipInSlot(chipIdx, slot.id);
                }
                setDraggingChipIdx(null);
              }}
              className={status === "correct" ? "cursor-default" : "cursor-pointer"}
            >
              <rect
                x={-boxW / 2}
                y={-boxH / 2}
                width={boxW}
                height={boxH}
                rx={8}
                fill={fill}
                stroke={stroke}
                strokeWidth={placedChip || isDragOver ? 2.2 : 1.8}
                strokeDasharray={placedChip ? undefined : "4 3"}
              />
              <text
                x={0}
                y={3.5}
                textAnchor="middle"
                fontSize={10.5}
                fontWeight={900}
                fill={textColor}
              >
                {labelText}
              </text>
            </g>
          );
        })}
      </SchematicRenderer>
    </div>
  );

  const controls = (
    <div className="space-y-3">
      <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--ink-mid)]">
        {activeChipIdx !== null
          ? `Click a target slot on the schematic to place "${chips[activeChipIdx]?.label}"`
          : "Drag a chip onto a slot, or click a chip then click a slot"}
      </p>

      <div className="flex flex-wrap gap-2.5">
        {chips.map((chip, idx) => {
          const isPlaced = placedChipIndices.has(idx);
          const isActive = activeChipIdx === idx;
          return (
            <button
              key={`${chip.label}-${idx}`}
              type="button"
              draggable={!isPlaced && status !== "correct"}
              disabled={isPlaced || status === "correct"}
              onDragStart={(e) => {
                if (isPlaced || status === "correct") return;
                setDraggingChipIdx(idx);
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", String(idx));
              }}
              onDragEnd={() => {
                setDraggingChipIdx(null);
                setDragOverSlotId(null);
              }}
              onClick={() => handleChipClick(idx)}
              className={`inline-flex items-center gap-2 rounded-2xl border-2 px-3.5 py-2.5 text-sm font-extrabold transition ${
                isPlaced
                  ? "border-dashed border-[var(--stroke)] bg-[var(--cream)] text-[var(--ink-soft)] opacity-50 cursor-not-allowed"
                  : isActive
                    ? "border-[var(--electric)] bg-[var(--electric-tint)] text-[var(--navy)] shadow-[0_3px_0_var(--electric)] cursor-pointer"
                    : "border-[var(--stroke)] bg-[var(--card)] text-[var(--navy)] shadow-[0_3px_0_var(--stroke)] hover:border-[var(--electric)] hover:bg-[var(--cream)] cursor-grab active:cursor-grabbing"
              }`}
            >
              <kbd className="ohmie-kbd">{idx + 1}</kbd>
              <span>{chip.label}</span>
            </button>
          );
        })}
      </div>

      {status !== "correct" && Object.keys(slotToChip).length > 0 && (
        <button
          type="button"
          onClick={handleClear}
          className="ohmie-btn-outline px-3.5 py-2 text-xs"
        >
          Clear Slots
        </button>
      )}
    </div>
  );

  const feedback =
    status === "correct"
      ? {
          kind: "correct" as const,
          title: "Every label locked in!",
          body: step.explanation || undefined,
        }
      : status === "wrong"
        ? {
            kind: "wrong" as const,
            title: "Not quite matched yet",
            body: "Click any red slot on the schematic to return its chip to the tray.",
          }
        : null;

  return (
    <SplitStepLayout
      stage={stage}
      stageLabel="Label the Schematic"
      ohmieMood={status === "correct" ? "celebrate" : status === "wrong" ? "sad" : "idle"}
      prompt={step.prompt ?? "Drag each label onto the matching slot."}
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
              label: status === "wrong" ? "Check Again" : "Check Labels",
              onClick: handleCheck,
              disabled: !allSlotsFilled,
              variant: "primary",
              shortcut: "Enter",
            }
      }
    />
  );
}

export default DragStep;
