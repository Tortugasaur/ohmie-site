"use client";

import type { AnimationItem } from "lottie-web";
import { useCallback, useEffect, useRef, useState } from "react";
import { getLottieUrl } from "../../../lib/curriculum/loader";

export interface LottieStageProps {
  clipName: string;
  stageIndex?: number;
  totalStages?: number;
  loop?: boolean;
  autoplay?: boolean;
  className?: string;
  ariaLabel?: string;
}

type LoadStatus = "loading" | "ready" | "error";

function getStageRange(
  totalFrames: number,
  stageIndex: number | undefined,
  totalStages: number | undefined,
): [number, number] {
  const maxFrame = Math.max(1, Math.floor(totalFrames) - 1);
  if (
    typeof totalStages !== "number" ||
    totalStages <= 1 ||
    typeof stageIndex !== "number"
  ) {
    return [0, maxFrame];
  }
  const clampedStage = Math.max(0, Math.min(totalStages - 1, Math.floor(stageIndex)));
  const start = Math.floor((clampedStage / totalStages) * maxFrame);
  const end = Math.max(
    start + 1,
    Math.min(maxFrame, Math.round(((clampedStage + 1) / totalStages) * maxFrame)),
  );
  return [start, end];
}

export default function LottieStage({
  clipName,
  stageIndex,
  totalStages,
  loop = true,
  autoplay = true,
  className = "",
  ariaLabel,
}: LottieStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const animRef = useRef<AnimationItem | null>(null);
  const prevStageRef = useRef<number | undefined>(undefined);
  const reducedMotionRef = useRef<boolean>(false);

  const [status, setStatus] = useState<LoadStatus>("loading");
  const [isPlaying, setIsPlaying] = useState<boolean>(autoplay);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);

  // Track prefers-reduced-motion media query
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      reducedMotionRef.current = mq.matches;
      setReducedMotion(mq.matches);
    };
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);

  // Load and mount Lottie animation when clipName changes
  useEffect(() => {
    const host = containerRef.current;
    if (!host) return;

    const controller = new AbortController();
    let disposed = false;

    setStatus("loading");
    prevStageRef.current = undefined;

    async function loadAnimation() {
      try {
        const url = getLottieUrl(clipName);
        const [res, lottieMod] = await Promise.all([
          fetch(url, { signal: controller.signal }),
          import("lottie-web"),
        ]);

        if (!res.ok) {
          throw new Error(`HTTP ${res.status} fetching Lottie clip ${clipName}`);
        }
        const animationData = await res.json();
        if (disposed || !containerRef.current) return;

        const lottie = lottieMod.default ?? lottieMod;
        const isStaged = typeof totalStages === "number" && totalStages > 1;
        const prefersReduced = reducedMotionRef.current;

        const anim = lottie.loadAnimation({
          container: containerRef.current,
          renderer: "svg",
          loop: isStaged ? false : loop && !prefersReduced,
          autoplay: false,
          animationData,
        });

        animRef.current = anim;

        const onComplete = () => {
          if (!anim.loop) {
            setIsPlaying(false);
          }
        };
        anim.addEventListener("complete", onComplete);

        const [startFrame, endFrame] = getStageRange(
          anim.totalFrames,
          stageIndex,
          totalStages,
        );

        if (prefersReduced) {
          anim.goToAndStop(isStaged ? endFrame : Math.floor(endFrame * 0.5), true);
          setIsPlaying(false);
        } else if (isStaged && typeof stageIndex === "number") {
          anim.playSegments([startFrame, endFrame], true);
          setIsPlaying(true);
        } else if (autoplay) {
          anim.goToAndPlay(0, true);
          setIsPlaying(true);
        } else {
          anim.goToAndStop(0, true);
          setIsPlaying(false);
        }

        prevStageRef.current = stageIndex;
        setStatus("ready");
      } catch (err) {
        if (disposed || (err instanceof DOMException && err.name === "AbortError")) {
          return;
        }
        setStatus("error");
        setIsPlaying(false);
      }
    }

    loadAnimation();

    return () => {
      disposed = true;
      controller.abort();
      if (animRef.current) {
        animRef.current.destroy();
        animRef.current = null;
      }
    };
    // Intentionally re-run only when clipName / loop / autoplay change;
    // stageIndex transitions are handled without re-fetching below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clipName, loop, autoplay]);

  // Scrub / play proportional segments when stageIndex or reducedMotion updates
  useEffect(() => {
    const anim = animRef.current;
    if (!anim || status !== "ready") return;
    if (typeof totalStages !== "number" || totalStages <= 1 || typeof stageIndex !== "number") {
      if (reducedMotion) {
        anim.pause();
        setIsPlaying(false);
      }
      return;
    }

    const [stageStart, stageEnd] = getStageRange(anim.totalFrames, stageIndex, totalStages);

    if (reducedMotion) {
      anim.goToAndStop(stageEnd, true);
      setIsPlaying(false);
      prevStageRef.current = stageIndex;
      return;
    }

    const prevStage = prevStageRef.current;
    if (prevStage === stageIndex) return;

    const fromFrame =
      typeof prevStage === "number" && prevStage < stageIndex
        ? getStageRange(anim.totalFrames, prevStage, totalStages)[1]
        : stageStart;

    anim.setLoop(false);
    anim.playSegments([Math.min(fromFrame, stageEnd), stageEnd], true);
    setIsPlaying(true);
    prevStageRef.current = stageIndex;
  }, [stageIndex, totalStages, reducedMotion, status]);

  const handleTogglePlay = useCallback(() => {
    const anim = animRef.current;
    if (!anim) return;
    if (isPlaying) {
      anim.pause();
      setIsPlaying(false);
    } else {
      const isStaged = typeof totalStages === "number" && totalStages > 1;
      if (isStaged && typeof stageIndex === "number") {
        const [startFrame, endFrame] = getStageRange(anim.totalFrames, stageIndex, totalStages);
        if (anim.currentFrame >= endFrame - 1) {
          anim.playSegments([startFrame, endFrame], true);
        } else {
          anim.play();
        }
      } else {
        anim.play();
      }
      setIsPlaying(true);
    }
  }, [isPlaying, stageIndex, totalStages]);

  const handleReplay = useCallback(() => {
    const anim = animRef.current;
    if (!anim) return;
    const isStaged = typeof totalStages === "number" && totalStages > 1;
    if (isStaged && typeof stageIndex === "number") {
      const [startFrame, endFrame] = getStageRange(anim.totalFrames, stageIndex, totalStages);
      anim.playSegments([startFrame, endFrame], true);
    } else {
      anim.goToAndPlay(0, true);
    }
    setIsPlaying(true);
  }, [stageIndex, totalStages]);

  const label = ariaLabel ?? `Animation: ${clipName.replace(/[_-]+/g, " ")}`;

  return (
    <div
      role="img"
      aria-label={label}
      className={`relative overflow-hidden rounded-2xl border border-[#E8E2D2] bg-[#FBF9F1] ${className}`.trim()}
    >
      <div
        ref={containerRef}
        className="flex min-h-[210px] w-full items-center justify-center p-3"
      />

      {status === "loading" && (
        <div
          aria-live="polite"
          className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#FBF9F1]/90 text-sm font-bold text-[#6B6257]"
        >
          <span className="h-6 w-6 animate-spin rounded-full border-2 border-[#E8E2D2] border-t-[#2EA8E6]" />
          <span>Loading animation…</span>
        </div>
      )}

      {status === "error" && (
        <div
          role="status"
          className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-[#F8F3E6] px-4 text-center"
        >
          <span className="text-xs font-extrabold uppercase tracking-wide text-[#D68F0A]">
            Visual preview unavailable
          </span>
          <span className="text-sm font-bold text-[#3C3C3C]">
            {clipName.replace(/[_-]+/g, " ")}
          </span>
        </div>
      )}

      {status === "ready" && (
        <div className="absolute right-2.5 bottom-2.5 flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleTogglePlay}
            aria-label={isPlaying ? "Pause animation" : "Play animation"}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E8E2D2] bg-white/90 text-[#3C3C3C] shadow-xs transition hover:bg-[#EAF6FD] hover:text-[#136A97]"
          >
            {isPlaying ? (
              <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true">
                <rect x="3" y="2.5" width="3.5" height="11" rx="1" />
                <rect x="9.5" y="2.5" width="3.5" height="11" rx="1" />
              </svg>
            ) : (
              <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true">
                <path d="M4.2 2.8a.75.75 0 0 1 1.13-.65l8.1 4.95a.75.75 0 0 1 0 1.28l-8.1 4.95A.75.75 0 0 1 4.2 12.7V2.8Z" />
              </svg>
            )}
          </button>
          <button
            type="button"
            onClick={handleReplay}
            aria-label="Replay animation"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E8E2D2] bg-white/90 text-[#3C3C3C] shadow-xs transition hover:bg-[#EAF6FD] hover:text-[#136A97]"
          >
            <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3.2 8a4.8 4.8 0 1 0 1.2-3.2L2.8 6.4" />
              <path d="M2.8 3.2v3.2h3.2" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}
