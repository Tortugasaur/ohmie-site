"use client";

// Lightweight browser-safe SFX manager for Ohmie Web App.
// Uses `.wav` assets from `/curriculum/sounds` (or `NEXT_PUBLIC_CURRICULUM_CDN_URL`),
// skips `.caf` files on non-Safari browsers, no-ops cleanly in SSR/Node, and persists
// the mute toggle in `localStorage` under `ohmie_web_sfx_muted`.

import { useSyncExternalStore } from "react";
import { getSoundUrl } from "./loader";

export const SFX_MUTED_STORAGE_KEY = "ohmie_web_sfx_muted";

export type SfxName = "correct" | "wrong" | "tap" | "complete";

export const SFX_FILE_MAP: Record<SfxName, string> = {
  correct: "answer_right.wav",
  wrong: "answer_wrong.wav",
  tap: "continue_tap.wav",
  complete: "streak_chime.wav",
};

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof Audio !== "undefined";
}

function isSafariBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  return /Safari/i.test(ua) && !/Chrome|Chromium|CriOS|Edg|OPR|Firefox|FxiOS/i.test(ua);
}

function safeReadStorage(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeWriteStorage(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

type SfxListener = () => void;
const sfxListeners = new Set<SfxListener>();

function notifySfxListeners(): void {
  for (const listener of sfxListeners) {
    listener();
  }
}

export function subscribeSfxMuted(listener: SfxListener): () => void {
  sfxListeners.add(listener);
  if (typeof window === "undefined") {
    return () => {
      sfxListeners.delete(listener);
    };
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === SFX_MUTED_STORAGE_KEY) {
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    sfxListeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function isSfxMuted(): boolean {
  return safeReadStorage(SFX_MUTED_STORAGE_KEY) === "1";
}

export function setSfxMuted(muted: boolean): void {
  safeWriteStorage(SFX_MUTED_STORAGE_KEY, muted ? "1" : "0");
  notifySfxListeners();
}

export function toggleSfxMuted(): boolean {
  const next = !isSfxMuted();
  setSfxMuted(next);
  return next;
}

export function useSfxMuted(): [boolean, () => boolean, (muted: boolean) => void] {
  const muted = useSyncExternalStore(
    subscribeSfxMuted,
    isSfxMuted,
    () => false,
  );
  return [muted, toggleSfxMuted, setSfxMuted];
}

const audioPool = new Map<string, HTMLAudioElement>();

export function canPlaySoundFile(fileName: string): boolean {
  if (!isBrowser()) return false;
  if (fileName.toLowerCase().endsWith(".caf") && !isSafariBrowser()) {
    return false;
  }
  return true;
}

export function playSoundFile(fileName: string, volume = 0.7): void {
  if (isSfxMuted() || !canPlaySoundFile(fileName)) return;

  const url = getSoundUrl(fileName);
  try {
    let audio = audioPool.get(url);
    if (!audio) {
      audio = new Audio(url);
      audio.preload = "auto";
      audioPool.set(url, audio);
    }
    audio.volume = Math.max(0, Math.min(1, volume));
    audio.currentTime = 0;
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {
        // Ignore browser autoplay policy rejections.
      });
    }
  } catch {
    // Never throw from UI sound playback.
  }
}

export function playSfx(name: SfxName, volume = 0.7): void {
  const fileName = SFX_FILE_MAP[name];
  if (!fileName) return;
  playSoundFile(fileName, volume);
}
