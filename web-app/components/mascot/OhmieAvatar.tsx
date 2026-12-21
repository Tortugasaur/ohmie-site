"use client";

import { useEffect, useRef, useState } from "react";
import type { AnimationItem } from "lottie-web";
import { getLottieUrl } from "@/lib/curriculum/loader";

export type OhmieMood = "idle" | "celebrate" | "sad" | "thumbsup" | "loading";

export interface OhmieAvatarProps {
  mood?: OhmieMood;
  size?: number;
  className?: string;
  alt?: string;
  /** Overrides the still shown under reduced motion or before the animation loads. Omitted: the mood's default. */
  fallbackSrc?: string;
}

const MOOD_TO_CLIP: Record<OhmieMood, string> = {
  idle: "idle",
  celebrate: "celebrate",
  sad: "sad",
  thumbsup: "thumbsup",
  loading: "loading",
};

const MOOD_TO_FALLBACK_SRC: Record<OhmieMood, string> = {
  idle: "/brand/ohmie-neutral.webp",
  celebrate: "/brand/ohmie-happy.webp",
  sad: "/brand/ohmie-neutral.webp",
  thumbsup: "/brand/ohmie-happy.webp",
  loading: "/brand/ohmie-neutral.webp",
};

function getReducedMotionPreference(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function OhmieAvatar({
  mood = "idle",
  size = 64,
  className = "",
  alt = "Ohmie mascot",
  fallbackSrc: fallbackOverride,
}: OhmieAvatarProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);
  const [lottieReady, setLottieReady] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);

    const onChange = (event: MediaQueryListEvent) => {
      setReducedMotion(event.matches);
    };
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  useEffect(() => {
    setLottieReady(false);

    if (reducedMotion || getReducedMotionPreference()) {
      return;
    }

    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    let animation: AnimationItem | null = null;
    const abortController = new AbortController();

    const clipName = MOOD_TO_CLIP[mood] ?? MOOD_TO_CLIP.idle;
    const clipUrl = getLottieUrl(clipName);

    void (async () => {
      try {
        const [lottieModule, response] = await Promise.all([
          import("lottie-web"),
          fetch(clipUrl, { signal: abortController.signal }),
        ]);

        if (cancelled || !response.ok) return;
        const animationData: unknown = await response.json();
        if (cancelled || !containerRef.current) return;

        const lottie = lottieModule.default ?? lottieModule;
        containerRef.current.replaceChildren();

        animation = lottie.loadAnimation({
          container: containerRef.current,
          renderer: "svg",
          loop: true,
          autoplay: true,
          animationData,
        });

        animation.addEventListener("data_failed", () => {
          if (!cancelled) setLottieReady(false);
        });
        animation.addEventListener("error", () => {
          if (!cancelled) setLottieReady(false);
        });

        setLottieReady(true);
      } catch {
        // Fallback static image remains visible on fetch/abort/parse failure.
        if (!cancelled) setLottieReady(false);
      }
    })();

    return () => {
      cancelled = true;
      abortController.abort();
      if (animation) {
        animation.destroy();
        animation = null;
      }
      container.replaceChildren();
    };
  }, [mood, reducedMotion]);

  const fallbackSrc = fallbackOverride ?? MOOD_TO_FALLBACK_SRC[mood] ?? MOOD_TO_FALLBACK_SRC.idle;
  const showFallback = reducedMotion || !lottieReady;

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{ width: size, height: size }}
      role="img"
      aria-label={alt}
    >
      {!reducedMotion && (
        <div
          ref={containerRef}
          aria-hidden="true"
          className={`w-full h-full ${lottieReady ? "opacity-100" : "opacity-0"}`}
        />
      )}
      {showFallback && (
        <img
          src={fallbackSrc}
          alt=""
          aria-hidden="true"
          width={size}
          height={size}
          className="absolute inset-0 w-full h-full object-contain pointer-events-none"
          draggable={false}
        />
      )}
    </div>
  );
}
