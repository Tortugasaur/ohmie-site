"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { SoftBrowsePaywallModal } from "./SoftBrowsePaywallModal";

export interface OpenPaywallOptions {
  source: string;
  lessonId?: number;
  courseName?: string;
  onUnlocked?: () => void;
}

export interface PaywallModalContextValue {
  isOpen: boolean;
  openPaywall: (options: OpenPaywallOptions) => void;
  closePaywall: () => void;
}

const PaywallModalContext = createContext<PaywallModalContextValue | null>(null);

export function PaywallModalProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [options, setOptions] = useState<OpenPaywallOptions>({ source: "unknown" });

  const openPaywall = useCallback((nextOptions: OpenPaywallOptions) => {
    setOptions(nextOptions);
    setIsOpen(true);
  }, []);

  const closePaywall = useCallback(() => {
    setIsOpen(false);
  }, []);

  const value = useMemo<PaywallModalContextValue>(
    () => ({
      isOpen,
      openPaywall,
      closePaywall,
    }),
    [isOpen, openPaywall, closePaywall],
  );

  return (
    <PaywallModalContext.Provider value={value}>
      {children}
      {isOpen && <SoftBrowsePaywallModal options={options} onClose={closePaywall} />}
    </PaywallModalContext.Provider>
  );
}

export function usePaywallModal(): PaywallModalContextValue {
  const ctx = useContext(PaywallModalContext);
  if (!ctx) {
    throw new Error("usePaywallModal() must be used within a <PaywallModalProvider>.");
  }
  return ctx;
}
