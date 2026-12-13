// Pure COPPA 13+ storage & shared-computer sign-out cleanup helpers (D-1616).
// Kept free of Supabase/React imports so both AuthProvider and headless unit tests can use them.

import { SFX_MUTED_STORAGE_KEY } from "../curriculum/sfx";
import { GUEST_PREVIEW_STORAGE_KEY, type StorageLike } from "../entitlements/paywallGate";

export const COPPA_STORAGE_KEY = "ohmie_web_coppa_v1";

/** All user/guest-scoped localStorage keys cleared on sign-out for shared school computers. */
export const SHARED_COMPUTER_USER_STORAGE_KEYS = [
  GUEST_PREVIEW_STORAGE_KEY,
  COPPA_STORAGE_KEY,
  SFX_MUTED_STORAGE_KEY,
] as const;

export type CoppaStatus = "unknown" | "confirmed_13_plus" | "under_13";

interface StoredCoppaRecord {
  is13Plus: boolean;
  confirmedAt: string;
}

function defaultStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readCoppaStatus(storage?: StorageLike | null): CoppaStatus {
  const store = storage === undefined ? defaultStorage() : storage;
  if (!store) return "unknown";
  try {
    const raw = store.getItem(COPPA_STORAGE_KEY);
    if (!raw) return "unknown";
    const parsed = JSON.parse(raw) as Partial<StoredCoppaRecord>;
    if (parsed.is13Plus === true) return "confirmed_13_plus";
    if (parsed.is13Plus === false) return "under_13";
    return "unknown";
  } catch {
    return "unknown";
  }
}

export function writeCoppaStatus(
  is13Plus: boolean,
  storage?: StorageLike | null,
  confirmedAt: string = new Date().toISOString(),
): CoppaStatus {
  const store = storage === undefined ? defaultStorage() : storage;
  if (store) {
    try {
      const payload: StoredCoppaRecord = { is13Plus, confirmedAt };
      store.setItem(COPPA_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota or private-mode errors.
    }
  }
  return is13Plus ? "confirmed_13_plus" : "under_13";
}

export function readCoppaStatusFromUser(
  user: { user_metadata?: Record<string, unknown> } | null | undefined,
): CoppaStatus {
  const val = user?.user_metadata?.coppa_13_plus_confirmed;
  if (val === true) return "confirmed_13_plus";
  if (val === false) return "under_13";
  return "unknown";
}

/**
 * Clears all user/guest-scoped browser storage keys on sign-out so the next student on a
 * shared school computer starts with a completely clean slate.
 */
export function clearSharedComputerUserStorage(storage?: StorageLike | null): void {
  const store = storage === undefined ? defaultStorage() : storage;
  if (!store) return;
  for (const key of SHARED_COMPUTER_USER_STORAGE_KEYS) {
    try {
      store.removeItem(key);
    } catch {
      // Ignore storage errors.
    }
  }
}
