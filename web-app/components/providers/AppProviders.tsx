"use client";

import { useEffect, type ReactNode } from "react";
import { AuthModalProvider } from "@/components/auth/AuthModalContext";
import { PaywallModalProvider } from "@/components/billing/PaywallModalContext";
import { initPostHog } from "@/lib/analytics/posthog";
import { AuthProvider } from "@/lib/auth/session";
import { ProgressProvider } from "@/lib/sync/progressContext";

export function AppProviders({ children }: { children: ReactNode }) {
  useEffect(() => {
    initPostHog();
  }, []);

  return (
    <AuthProvider>
      <ProgressProvider>
        <AuthModalProvider>
          <PaywallModalProvider>{children}</PaywallModalProvider>
        </AuthModalProvider>
      </ProgressProvider>
    </AuthProvider>
  );
}
