"use client";

// React ProgressProvider & useProgress() hook wrapping ProgressSyncController v2,
// GuestPreviewStore fallback for signed-out visitors, and SFX mute synchronization.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "../auth/session";
import { isSfxMuted, setSfxMuted, subscribeSfxMuted } from "../curriculum/sfx";
import {
  guestPreviewStore,
  hasCompletedGuestPreview,
  mergeGuestPreviewIntoSnapshot,
} from "../entitlements/paywallGate";
import { getSupabaseBrowserClient } from "../supabase/client";
import {
  createDefaultSnapshot,
  formatLocalDay,
  ProgressSyncController,
  recordLessonCompletion,
  type ProgressSnapshot,
  type ProgressSyncTransport,
} from "./progressSync";
import { createSupabaseProgressTransport } from "./supabaseTransport";

export type ProgressSyncStatus =
  | "idle"
  | "syncing"
  | "synced"
  | "offline"
  | "schema_ahead";

export interface CompleteLessonInput {
  lessonId: number;
  subjectId: string;
  sectionId?: string;
  xpEarned?: number;
  coinsEarned?: number;
  /** XP top-up for a lesson already completed this run; see RecordLessonCompletionInput.topUpOnly. */
  topUpOnly?: boolean;
}

export interface ProgressContextValue {
  snapshot: ProgressSnapshot;
  syncStatus: ProgressSyncStatus;
  completeLesson: (input: CompleteLessonInput) => Promise<ProgressSnapshot>;
  toggleSound: () => void;
  setSoundOn: (on: boolean) => void;
  refreshGuestSnapshot: () => void;
}

const ProgressContext = createContext<ProgressContextValue | null>(null);

function createNoopProgressTransport(): ProgressSyncTransport {
  return {
    async pull() {
      return null;
    },
    async push() {
      // Local-only dev fallback when Supabase env vars are absent.
    },
  };
}

function createControllerWithBestEffortTransport(): {
  controller: ProgressSyncController;
  isRemote: boolean;
} {
  try {
    const supabase = getSupabaseBrowserClient();
    return {
      controller: new ProgressSyncController(createSupabaseProgressTransport(supabase)),
      isRemote: true,
    };
  } catch {
    return {
      controller: new ProgressSyncController(createNoopProgressTransport()),
      isRemote: false,
    };
  }
}

function buildGuestSnapshot(): ProgressSnapshot {
  const today = formatLocalDay();
  const base = createDefaultSnapshot(today);
  const soundOn = !isSfxMuted();
  const guest = guestPreviewStore.read();
  const hasUsed = hasCompletedGuestPreview(guest);

  if (!hasUsed) {
    return {
      ...base,
      soundOn,
    };
  }

  return {
    ...base,
    xp: guest.xpEarned,
    streak: 1,
    lastStreakDay: today,
    completedLessons: guest.completedLessonId !== null ? [guest.completedLessonId] : [],
    selectedTopicID: guest.subjectId ?? base.selectedTopicID,
    lastActiveTopicID: guest.subjectId ?? undefined,
    completedLessonToday: true,
    lessonsToday: 1,
    studiedDays: [today],
    soundOn,
  };
}

export function ProgressProvider({ children }: { children: ReactNode }) {
  const { user, isSignedIn } = useAuth();
  const [snapshot, setSnapshot] = useState<ProgressSnapshot>(() => createDefaultSnapshot());
  const [syncStatus, setSyncStatus] = useState<ProgressSyncStatus>("idle");

  const controllerEntryRef = useRef<{
    controller: ProgressSyncController;
    isRemote: boolean;
  } | null>(null);
  const activeUserIdRef = useRef<string | null>(null);
  const soundOnRef = useRef<boolean>(true);
  soundOnRef.current = snapshot.soundOn;

  const getControllerEntry = useCallback(() => {
    if (!controllerEntryRef.current) {
      controllerEntryRef.current = createControllerWithBestEffortTransport();
    }
    return controllerEntryRef.current;
  }, []);

  const refreshGuestSnapshot = useCallback(() => {
    if (activeUserIdRef.current !== null) return;
    setSnapshot(buildGuestSnapshot());
  }, []);

  // Keep snapshot.soundOn aligned if SFX mute state is toggled directly via sfx.ts
  useEffect(() => {
    return subscribeSfxMuted(() => {
      const nextSoundOn = !isSfxMuted();
      setSnapshot((prev) => (prev.soundOn === nextSoundOn ? prev : { ...prev, soundOn: nextSoundOn }));
    });
  }, []);

  // Pull on signed-in user.id transition; reset & mirror guest preview on sign-out.
  useEffect(() => {
    let cancelled = false;
    const { controller, isRemote } = getControllerEntry();

    if (!isSignedIn || !user) {
      if (activeUserIdRef.current !== null) {
        controller.resetForUserSwitch();
      }
      activeUserIdRef.current = null;
      setSyncStatus("idle");
      setSnapshot(buildGuestSnapshot());
      return;
    }

    const userId = user.id;
    activeUserIdRef.current = userId;
    setSyncStatus("syncing");

    async function pullForUser() {
      try {
        const outcome = await controller.pull(userId, { isAnonymous: false });
        if (cancelled || activeUserIdRef.current !== userId) return;

        if (outcome === "schemaAhead") {
          setSyncStatus("schema_ahead");
          return;
        }
        if (outcome === "rejectedAnonymous") {
          setSyncStatus("idle");
          return;
        }

        const pendingGuest = guestPreviewStore.read();
        if (hasCompletedGuestPreview(pendingGuest)) {
          controller.applyLocalUpdate((cur) =>
            mergeGuestPreviewIntoSnapshot(cur, pendingGuest),
          );
          setSnapshot(controller.snapshot);
          const pushRes = await controller.push(userId);
          if (cancelled || activeUserIdRef.current !== userId) return;
          if (pushRes === "pushed") {
            guestPreviewStore.clear();
          } else if (pushRes === "blockedSchemaAhead") {
            setSyncStatus("schema_ahead");
            return;
          }
        }

        const pulled = controller.snapshot;
        setSnapshot(pulled);
        setSfxMuted(!pulled.soundOn);
        setSyncStatus(isRemote ? "synced" : "idle");
      } catch {
        if (cancelled || activeUserIdRef.current !== userId) return;
        setSyncStatus("offline");
      }
    }

    void pullForUser();

    return () => {
      cancelled = true;
    };
  }, [getControllerEntry, isSignedIn, user]);

  const completeLesson = useCallback(
    async (input: CompleteLessonInput): Promise<ProgressSnapshot> => {
      const userId = activeUserIdRef.current;

      if (!userId) {
        guestPreviewStore.recordCompletion({
          lessonId: input.lessonId,
          subjectId: input.subjectId,
          xpEarned: input.xpEarned ?? 25,
        });
        const guestNext = buildGuestSnapshot();
        setSnapshot(guestNext);
        return guestNext;
      }

      const { controller, isRemote } = getControllerEntry();
      controller.applyLocalUpdate((current) => recordLessonCompletion(current, input));
      const nextSnapshot = controller.snapshot;
      setSnapshot(nextSnapshot);

      try {
        setSyncStatus("syncing");
        if (!controller.canPush) {
          const pullOutcome = await controller.pull(userId, { isAnonymous: false });
          if (pullOutcome === "schemaAhead") {
            setSyncStatus("schema_ahead");
            return controller.snapshot;
          }
          if (pullOutcome === "merged" || pullOutcome === "noRow") {
            setSnapshot(controller.snapshot);
          }
        }

        const pushOutcome = await controller.push(userId);
        if (pushOutcome === "pushed") {
          setSyncStatus(isRemote ? "synced" : "idle");
        } else if (pushOutcome === "blockedSchemaAhead") {
          setSyncStatus("schema_ahead");
        }
      } catch {
        setSyncStatus("offline");
      }

      return controller.snapshot;
    },
    [getControllerEntry],
  );

  const setSoundOn = useCallback(
    (on: boolean) => {
      setSfxMuted(!on);
      soundOnRef.current = on;

      const userId = activeUserIdRef.current;
      if (!userId) {
        setSnapshot((prev) => ({ ...prev, soundOn: on }));
        return;
      }

      const { controller, isRemote } = getControllerEntry();
      controller.applyLocalUpdate((current) => ({ ...current, soundOn: on }));
      setSnapshot(controller.snapshot);

      if (controller.canPush) {
        void controller
          .push(userId)
          .then((outcome) => {
            if (activeUserIdRef.current !== userId) return;
            if (outcome === "pushed") {
              setSyncStatus(isRemote ? "synced" : "idle");
            } else if (outcome === "blockedSchemaAhead") {
              setSyncStatus("schema_ahead");
            }
          })
          .catch(() => {
            if (activeUserIdRef.current === userId) {
              setSyncStatus("offline");
            }
          });
      }
    },
    [getControllerEntry],
  );

  const toggleSound = useCallback(() => {
    setSoundOn(!soundOnRef.current);
  }, [setSoundOn]);

  const value = useMemo<ProgressContextValue>(
    () => ({
      snapshot,
      syncStatus,
      completeLesson,
      toggleSound,
      setSoundOn,
      refreshGuestSnapshot,
    }),
    [snapshot, syncStatus, completeLesson, toggleSound, setSoundOn, refreshGuestSnapshot],
  );

  return <ProgressContext.Provider value={value}>{children}</ProgressContext.Provider>;
}

export function useProgress(): ProgressContextValue {
  const ctx = useContext(ProgressContext);
  if (!ctx) {
    throw new Error("useProgress() must be used within a <ProgressProvider>.");
  }
  return ctx;
}
