"use client";

// Headless AuthProvider & useAuth() hook wrapping Supabase Auth for Ohmie Web App.
// Enforces:
//   - Real Ohmie accounts only (anonymous Supabase sessions rejected)
//   - PostHog identify/reset on sign-in/sign-out (D-1876)
//   - RevenueCat Web Billing configure/reset with UPPERCASE user IDs (D-1875)
//   - Guest-preview ProgressSync v2 merge on sign-in
//   - Shared school computer localStorage cleanup on sign-out
//   - COPPA 13+ gate persistence in localStorage (`ohmie_web_coppa_v1`) and
//     Supabase `user_metadata.coppa_13_plus_confirmed` (D-1616)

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
import type { Session, User } from "@supabase/supabase-js";
import { identifyLearner, resetLearnerIdentity } from "../analytics/posthog";
import { configureWebBilling, resetWebBillingSession } from "../billing/revenuecat";
import {
  GuestPreviewStore,
  hasCompletedGuestPreview,
  mergeGuestPreviewIntoSnapshot,
  resolveProEntitlement,
  type ProEntitlementResult,
  type ProEntitlementSource,
} from "../entitlements/paywallGate";
import { getSupabaseBrowserClient, isRealOhmieUser } from "../supabase/client";
import { ProgressSyncController } from "../sync/progressSync";
import { createSupabaseProgressTransport } from "../sync/supabaseTransport";
import {
  clearSharedComputerUserStorage,
  COPPA_STORAGE_KEY,
  readCoppaStatus,
  readCoppaStatusFromUser,
  SHARED_COMPUTER_USER_STORAGE_KEYS,
  writeCoppaStatus,
  type CoppaStatus,
} from "./coppaStorage";

export {
  clearSharedComputerUserStorage,
  COPPA_STORAGE_KEY,
  readCoppaStatus,
  readCoppaStatusFromUser,
  SHARED_COMPUTER_USER_STORAGE_KEYS,
  writeCoppaStatus,
  type CoppaStatus,
};

export interface AuthContextValue {
  user: User | null;
  session: Session | null;
  isSignedIn: boolean;
  isPro: boolean;
  proSource: ProEntitlementSource;
  subscriptionStore: string | null;
  subscriptionStatus: string | null;
  currentPeriodEnd: string | null;
  willRenew: boolean | null;
  orgName: string | null;
  orgExpiresAt: string | null;
  loading: boolean;
  coppaStatus: CoppaStatus;
  confirmCoppa13Plus: (is13Plus: boolean) => Promise<CoppaStatus>;
  refreshProEntitlement: () => Promise<boolean>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** Longest a page waits on session restore before treating the visitor as a guest. */
const AUTH_BOOTSTRAP_TIMEOUT_MS = 8_000;

async function mergeGuestPreviewForUser(userId: string): Promise<void> {
  const guestStore = new GuestPreviewStore();
  const guestState = guestStore.read();
  if (!hasCompletedGuestPreview(guestState)) return;

  try {
    const supabase = getSupabaseBrowserClient();
    const transport = createSupabaseProgressTransport(supabase);
    const controller = new ProgressSyncController(transport);
    const pullOutcome = await controller.pull(userId, { isAnonymous: false });
    if (pullOutcome === "schemaAhead" || pullOutcome === "rejectedAnonymous") return;

    controller.applyLocalUpdate((current) =>
      mergeGuestPreviewIntoSnapshot(current, guestState),
    );
    const pushOutcome = await controller.push(userId);
    if (pushOutcome === "pushed") {
      guestStore.clear();
    }
  } catch {
    // Keep guest preview stored so a subsequent sign-in/sync attempt can retry.
  }
}

interface ProEntitlementState {
  isPro: boolean;
  proSource: ProEntitlementSource;
  subscriptionStore: string | null;
  subscriptionStatus: string | null;
  currentPeriodEnd: string | null;
  willRenew: boolean | null;
  orgName: string | null;
  orgExpiresAt: string | null;
}

const EMPTY_PRO_STATE: ProEntitlementState = {
  isPro: false,
  proSource: "none",
  subscriptionStore: null,
  subscriptionStatus: null,
  currentPeriodEnd: null,
  willRenew: null,
  orgName: null,
  orgExpiresAt: null,
};

function toProEntitlementState(res: ProEntitlementResult): ProEntitlementState {
  return {
    isPro: res.isPro,
    proSource: res.source,
    subscriptionStore: res.subscriptionStore ?? null,
    subscriptionStatus: res.subscriptionStatus ?? null,
    currentPeriodEnd: res.currentPeriodEnd ?? null,
    willRenew: res.willRenew ?? null,
    orgName: res.orgName ?? null,
    orgExpiresAt: res.orgExpiresAt ?? null,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [proState, setProState] = useState<ProEntitlementState>(EMPTY_PRO_STATE);
  const [loading, setLoading] = useState<boolean>(true);
  const [coppaStatus, setCoppaStatus] = useState<CoppaStatus>("unknown");
  const activeUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    setCoppaStatus(readCoppaStatus());
  }, []);

  const handleSignedOutCleanup = useCallback(() => {
    activeUserIdRef.current = null;
    setSession(null);
    setUser(null);
    setProState(EMPTY_PRO_STATE);
    setCoppaStatus("unknown");
    resetLearnerIdentity();
    resetWebBillingSession();
    clearSharedComputerUserStorage();
  }, []);

  const refreshProEntitlement = useCallback(async (): Promise<boolean> => {
    const currentUserId = activeUserIdRef.current;
    if (!currentUserId) {
      setProState(EMPTY_PRO_STATE);
      return false;
    }
    let supabase = null;
    try {
      supabase = getSupabaseBrowserClient();
    } catch {
      supabase = null;
    }
    try {
      const result = await resolveProEntitlement(currentUserId, { supabase });
      if (activeUserIdRef.current === currentUserId) {
        setProState(toProEntitlementState(result));
      }
      return result.isPro;
    } catch {
      if (activeUserIdRef.current === currentUserId) {
        setProState(EMPTY_PRO_STATE);
      }
      return false;
    }
  }, []);

  const applySession = useCallback(
    async (nextSession: Session | null) => {
      const nextUser = nextSession?.user ?? null;

      // Reject anonymous sessions (consistent with iOS OhmieAuthentication & auth/callback).
      if (nextUser && !isRealOhmieUser(nextUser)) {
        try {
          const supabase = getSupabaseBrowserClient();
          await supabase.auth.signOut();
        } catch {
          // Ignore signOut failure if client is unavailable.
        }
        handleSignedOutCleanup();
        return;
      }

      if (!nextUser) {
        if (activeUserIdRef.current !== null) {
          handleSignedOutCleanup();
        } else {
          setSession(null);
          setUser(null);
          setProState(EMPTY_PRO_STATE);
        }
        return;
      }

      const isNewSignIn = activeUserIdRef.current !== nextUser.id;
      activeUserIdRef.current = nextUser.id;

      if (isNewSignIn) {
        // Merge any completed guest preview lesson into ProgressSync v2 BEFORE
        // publishing `user`/`session` to React state so ProgressProvider never
        // pulls a pre-merge `noRow` snapshot and overwrites guest XP.
        await mergeGuestPreviewForUser(nextUser.id);
        if (activeUserIdRef.current !== nextUser.id) return;
      }

      setSession(nextSession);
      setUser(nextUser);

      // Sync COPPA 13+ state between Supabase user_metadata and localStorage.
      const remoteCoppa = readCoppaStatusFromUser(nextUser);
      const localCoppa = readCoppaStatus();
      if (remoteCoppa !== "unknown") {
        writeCoppaStatus(remoteCoppa === "confirmed_13_plus");
        setCoppaStatus(remoteCoppa);
      } else if (localCoppa !== "unknown") {
        setCoppaStatus(localCoppa);
        try {
          const supabase = getSupabaseBrowserClient();
          await supabase.auth.updateUser({
            data: { coppa_13_plus_confirmed: localCoppa === "confirmed_13_plus" },
          });
        } catch {
          // Best-effort sync to user_metadata.
        }
      }

      if (isNewSignIn) {
        // D-1876: Identify learner in PostHog with Supabase user ID.
        identifyLearner(nextUser.id);

        // D-1875: Configure RevenueCat Web Billing with UPPERCASE Supabase UUID,
        // and resolve Pro across Supabase `subscriptions`, `org_members`, and RevenueCat.
        try {
          configureWebBilling(nextUser.id);
        } catch {
          // RevenueCat Web Billing key may be unset in local dev.
        }
        let supabase = null;
        try {
          supabase = getSupabaseBrowserClient();
        } catch {
          supabase = null;
        }
        try {
          const result = await resolveProEntitlement(nextUser.id, { supabase });
          if (activeUserIdRef.current === nextUser.id) {
            setProState(toProEntitlementState(result));
          }
        } catch {
          if (activeUserIdRef.current === nextUser.id) {
            setProState(EMPTY_PRO_STATE);
          }
        }
      }
    },
    [handleSignedOutCleanup],
  );

  useEffect(() => {
    let mounted = true;
    let unsubscribe: (() => void) | null = null;

    // A stalled session restore must not hold every gated page on its loading screen: after the
    // timeout the visitor is treated as a guest, and a late session still applies through applySession.
    const loadingFallback = setTimeout(() => {
      if (mounted) setLoading(false);
    }, AUTH_BOOTSTRAP_TIMEOUT_MS);

    async function bootstrap() {
      try {
        const supabase = getSupabaseBrowserClient();
        const { data } = await supabase.auth.getSession();
        if (mounted) {
          await applySession(data.session ?? null);
        }
        const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
          if (!mounted) return;
          void applySession(nextSession ?? null);
        });
        unsubscribe = () => listener.subscription.unsubscribe();
      } catch {
        // Supabase env vars may be absent in headless/local preview builds; degrade cleanly to guest mode.
      } finally {
        clearTimeout(loadingFallback);
        if (mounted) {
          setLoading(false);
        }
      }
    }

    void bootstrap();

    return () => {
      mounted = false;
      clearTimeout(loadingFallback);
      unsubscribe?.();
    };
  }, [applySession]);

  const confirmCoppa13Plus = useCallback(async (is13Plus: boolean): Promise<CoppaStatus> => {
    const nextStatus = writeCoppaStatus(is13Plus);
    setCoppaStatus(nextStatus);

    if (activeUserIdRef.current) {
      try {
        const supabase = getSupabaseBrowserClient();
        await supabase.auth.updateUser({
          data: { coppa_13_plus_confirmed: is13Plus },
        });
      } catch {
        // Local storage already persisted; metadata sync can retry on next sign-in.
      }
    }
    return nextStatus;
  }, []);

  const signOut = useCallback(async () => {
    try {
      const supabase = getSupabaseBrowserClient();
      await supabase.auth.signOut();
    } catch {
      // Proceed with local cleanup even if network signOut fails.
    } finally {
      handleSignedOutCleanup();
    }
  }, [handleSignedOutCleanup]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      session,
      isSignedIn: Boolean(user),
      isPro: proState.isPro,
      proSource: proState.proSource,
      subscriptionStore: proState.subscriptionStore,
      subscriptionStatus: proState.subscriptionStatus,
      currentPeriodEnd: proState.currentPeriodEnd,
      willRenew: proState.willRenew,
      orgName: proState.orgName,
      orgExpiresAt: proState.orgExpiresAt,
      loading,
      coppaStatus,
      confirmCoppa13Plus,
      refreshProEntitlement,
      signOut,
    }),
    [
      user,
      session,
      proState,
      loading,
      coppaStatus,
      confirmCoppa13Plus,
      refreshProEntitlement,
      signOut,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth() must be used within an <AuthProvider>.");
  }
  return ctx;
}
