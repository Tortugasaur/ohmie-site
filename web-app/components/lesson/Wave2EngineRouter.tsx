"use client";

import {
  lazy,
  Suspense,
  type ComponentType,
  type LazyExoticComponent,
} from "react";
import { IOS_ONLY_BADGE_LABEL, type LessonStep } from "@/lib/curriculum/types";

export const WAVE2_ENGINE_FAMILIES = [
  "cppLab",
  "reveal.cpp",
  "circuitLab.drone",
  "circuitLab.droneRoad",
  "circuitLab.calcSpace",
  "reveal.calcSpace",
] as const;

export type Wave2EngineFamily = (typeof WAVE2_ENGINE_FAMILIES)[number];

export interface Wave2EngineRouterProps {
  step: LessonStep;
  onComplete?: (correct: boolean) => void;
  disabled?: boolean;
}

export type Wave2EngineComponent = ComponentType<Wave2EngineRouterProps>;
export type Wave2EngineLoader = () => Promise<{ default: Wave2EngineComponent }>;

/**
 * Pluggable lazy registry for Wave 2 interactive benches.
 * Stage 6A keeps this map empty so Three.js & bench chunks stay tree-shaken off Wave 1 bundles.
 * Stage 6B registers dynamic `() => import(...)` loaders per engine family.
 */
const WAVE2_ENGINE_REGISTRY: Record<string, Wave2EngineLoader | undefined> = {
  cppLab: undefined,
  "reveal.cpp": undefined,
  "circuitLab.drone": undefined,
  "circuitLab.droneRoad": undefined,
  "circuitLab.calcSpace": undefined,
  "reveal.calcSpace": undefined,
};

const lazyEngineCache = new Map<string, LazyExoticComponent<Wave2EngineComponent>>();

export function resolveWave2EngineKey(step: LessonStep): string {
  return step.engineFamily ?? step.stepType;
}

export function registerWave2Engine(family: string, loader: Wave2EngineLoader): void {
  WAVE2_ENGINE_REGISTRY[family] = loader;
  lazyEngineCache.delete(family);
}

export function hasWave2Engine(engineKey: string): boolean {
  return typeof WAVE2_ENGINE_REGISTRY[engineKey] === "function";
}

function getLazyEngine(engineKey: string): LazyExoticComponent<Wave2EngineComponent> | null {
  const existing = lazyEngineCache.get(engineKey);
  if (existing) return existing;

  const loader = WAVE2_ENGINE_REGISTRY[engineKey];
  if (!loader) return null;

  const LazyEngine = lazy(loader);
  lazyEngineCache.set(engineKey, LazyEngine);
  return LazyEngine;
}

function Wave2EngineSkeleton({ engineKey }: { engineKey: string }) {
  return (
    <div
      className="ohmie-card p-6 space-y-4"
      role="status"
      aria-live="polite"
      aria-label={`Loading interactive bench ${engineKey}`}
    >
      <div className="h-4 w-36 rounded-md bg-[var(--cream-deep)] motion-safe:animate-pulse" />
      <div className="h-56 w-full rounded-xl bg-[var(--cream)] border border-[var(--stroke)] motion-safe:animate-pulse" />
      <div className="flex items-center justify-between gap-3">
        <div className="h-9 w-28 rounded-xl bg-[var(--cream-deep)] motion-safe:animate-pulse" />
        <div className="h-9 w-24 rounded-xl bg-[var(--cream-deep)] motion-safe:animate-pulse" />
      </div>
    </div>
  );
}

function Wave2FallbackCard({
  step,
  engineKey,
}: {
  step: LessonStep;
  engineKey: string;
}) {
  return (
    <div className="ohmie-card p-6 sm:p-7">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center rounded-full bg-[var(--amber-tint)] px-3 py-1 text-xs font-extrabold tracking-wide text-[var(--amber-text)]">
          {IOS_ONLY_BADGE_LABEL}
        </span>
        <span className="inline-flex items-center rounded-full bg-[var(--cream)] px-2.5 py-1 text-[11px] font-bold text-[var(--ink-mid)] border border-[var(--stroke)]">
          {engineKey}
        </span>
      </div>

      {step.prompt && (
        <p className="mt-4 text-base font-bold text-[var(--navy)] leading-snug">
          {step.prompt}
        </p>
      )}

      <p className="mt-2 text-sm text-[var(--ink-mid)] leading-relaxed">
        This interactive lab is available today in the Ohmie iOS app and is being brought to Ohmie Desktop next.
      </p>
    </div>
  );
}

export function Wave2EngineRouter({
  step,
  onComplete,
  disabled = false,
}: Wave2EngineRouterProps) {
  const engineKey = resolveWave2EngineKey(step);
  const LazyEngine = getLazyEngine(engineKey);

  if (!LazyEngine) {
    return <Wave2FallbackCard step={step} engineKey={engineKey} />;
  }

  return (
    <Suspense fallback={<Wave2EngineSkeleton engineKey={engineKey} />}>
      <LazyEngine step={step} onComplete={onComplete} disabled={disabled} />
    </Suspense>
  );
}
