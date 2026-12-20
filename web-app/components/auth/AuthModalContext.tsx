"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { AuthModal } from "./AuthModal";

export interface OpenAuthModalOptions {
  mode?: "signin" | "signup";
  nextPath?: string;
  reason?: "guest_preview_complete" | "signup_required" | "redeem" | "ask_ohmie" | "general";
  xpToSave?: number;
  onSuccess?: () => void;
}

export interface AuthModalContextValue {
  isOpen: boolean;
  openAuthModal: (options?: OpenAuthModalOptions) => void;
  closeAuthModal: () => void;
}

const AuthModalContext = createContext<AuthModalContextValue | null>(null);

export function AuthModalProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [options, setOptions] = useState<OpenAuthModalOptions>({});

  const openAuthModal = useCallback((nextOptions?: OpenAuthModalOptions) => {
    setOptions(nextOptions ?? {});
    setIsOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setIsOpen(false);
  }, []);

  const value = useMemo<AuthModalContextValue>(
    () => ({
      isOpen,
      openAuthModal,
      closeAuthModal,
    }),
    [isOpen, openAuthModal, closeAuthModal],
  );

  return (
    <AuthModalContext.Provider value={value}>
      {children}
      {isOpen && <AuthModal options={options} onClose={closeAuthModal} />}
    </AuthModalContext.Provider>
  );
}

export function useAuthModal(): AuthModalContextValue {
  const ctx = useContext(AuthModalContext);
  if (!ctx) {
    throw new Error("useAuthModal() must be used within an <AuthModalProvider>.");
  }
  return ctx;
}
