// Isolated completion store for the desktop Chapter 1 preview lessons (Collin, 2026-12-20, msg f5ca35e06b8a).
// Each lesson keeps its own record under desktopPreviewStorageKey(key) in this browser only. Nothing here touches
// iOS lesson progress: no progress.completeLesson, no guest preview slot, no lesson-session telemetry, no XP totals,
// no migration. Same never-downgrade rule as the shared stores: a later assisted pass never lowers a mastery result.

import { desktopPreviewStorageKey, type DesktopLessonKey } from "./desktopChapter1";

export interface DesktopPreviewStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface DesktopPreviewRecord {
  key: DesktopLessonKey;
  /** Best result so far: 30 unaided, 25 assisted (preview only, never added to any XP total). */
  xpEarned: number;
  /** True once any attempt was solved without Help; never goes back to false. */
  unaided: boolean;
  firstCompletedAt: string;
  lastCompletedAt: string;
  completions: number;
}

/** Fired on window after every write so open views can re-read. */
export const DESKTOP_PREVIEW_CHANGE_EVENT = "ohmie:desktop-preview-change";

function browserStorage(): DesktopPreviewStorage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function announce(key: DesktopLessonKey): void {
  if (typeof window === "undefined" || typeof window.dispatchEvent !== "function") return;
  try {
    window.dispatchEvent(new CustomEvent(DESKTOP_PREVIEW_CHANGE_EVENT, { detail: { key } }));
  } catch {
    // Old browsers without CustomEvent: views re-read on their next mount.
  }
}

function cleanXp(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
}

export class DesktopPreviewStore {
  private readonly storage: DesktopPreviewStorage | null;

  constructor(storage?: DesktopPreviewStorage | null) {
    this.storage = storage === undefined ? browserStorage() : storage;
  }

  read(key: DesktopLessonKey): DesktopPreviewRecord | null {
    if (!this.storage) return null;
    try {
      const raw = this.storage.getItem(desktopPreviewStorageKey(key));
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<DesktopPreviewRecord>;
      if (parsed.key !== key || typeof parsed.lastCompletedAt !== "string") return null;
      return {
        key,
        xpEarned: cleanXp(parsed.xpEarned),
        unaided: parsed.unaided === true,
        firstCompletedAt: typeof parsed.firstCompletedAt === "string" ? parsed.firstCompletedAt : parsed.lastCompletedAt,
        lastCompletedAt: parsed.lastCompletedAt,
        completions: Math.max(1, cleanXp(parsed.completions)),
      };
    } catch {
      return null;
    }
  }

  isComplete(key: DesktopLessonKey): boolean {
    return this.read(key) !== null;
  }

  /** One finished run of the lesson. Keeps the best result: XP and the unaided flag only ever go up. */
  recordCompletion(
    key: DesktopLessonKey,
    input: { xpEarned: number; unaided: boolean; completedAt?: string },
  ): DesktopPreviewRecord {
    const existing = this.read(key);
    const at = input.completedAt ?? new Date().toISOString();
    const next: DesktopPreviewRecord = {
      key,
      xpEarned: Math.max(existing?.xpEarned ?? 0, cleanXp(input.xpEarned)),
      unaided: (existing?.unaided ?? false) || input.unaided,
      firstCompletedAt: existing?.firstCompletedAt ?? at,
      lastCompletedAt: at,
      completions: (existing?.completions ?? 0) + 1,
    };
    this.write(next);
    return next;
  }

  /**
   * An assisted pass later solved unaided (a replay from the recap): raise the same record to mastery. Only upward,
   * never a second completion, and nothing happens when the lesson was never completed.
   */
  upgradeToUnaided(key: DesktopLessonKey, xpEarned: number): DesktopPreviewRecord | null {
    const existing = this.read(key);
    if (!existing) return null;
    const xp = cleanXp(xpEarned);
    if (existing.unaided && xp <= existing.xpEarned) return existing;
    const next: DesktopPreviewRecord = { ...existing, unaided: true, xpEarned: Math.max(existing.xpEarned, xp) };
    this.write(next);
    return next;
  }

  clear(key: DesktopLessonKey): void {
    if (!this.storage) return;
    try {
      this.storage.removeItem(desktopPreviewStorageKey(key));
    } catch {
      // Ignore storage errors.
    }
    announce(key);
  }

  private write(record: DesktopPreviewRecord): void {
    if (this.storage) {
      try {
        this.storage.setItem(desktopPreviewStorageKey(record.key), JSON.stringify(record));
      } catch {
        // Private mode or a full quota: the run still finishes, it just is not remembered.
      }
    }
    announce(record.key);
  }
}

export const desktopPreviewStore = new DesktopPreviewStore();
