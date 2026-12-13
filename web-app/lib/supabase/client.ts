"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient, User } from "@supabase/supabase-js";

const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://jhgafhzojobqbiubqhef.supabase.co";
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

let cachedClient: SupabaseClient | null = null;

export function getSupabaseBrowserClient(): SupabaseClient {
  if (!SUPABASE_ANON_KEY) {
    throw new Error("NEXT_PUBLIC_SUPABASE_ANON_KEY is not configured.");
  }
  if (!cachedClient) {
    cachedClient = createBrowserClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }
  return cachedClient;
}

/** Matches iOS `OhmieAuthentication.swift`: anonymous Supabase users are never real Ohmie accounts. */
export function isRealOhmieUser(user: User | null | undefined): user is User {
  if (!user) return false;
  return (user as User & { is_anonymous?: boolean }).is_anonymous !== true;
}

export async function signInWithOAuthProvider(provider: "google" | "apple", nextPath = "/home") {
  const supabase = getSupabaseBrowserClient();
  const origin = typeof window !== "undefined" ? window.location.origin : "https://app.ohmie.io";
  const redirectTo = `${origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
  return supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo },
  });
}

export async function signInWithEmail(email: string, password: string) {
  const supabase = getSupabaseBrowserClient();
  return supabase.auth.signInWithPassword({ email, password });
}

export async function signUpWithEmail(email: string, password: string, nextPath = "/home") {
  const supabase = getSupabaseBrowserClient();
  const origin = typeof window !== "undefined" ? window.location.origin : "https://app.ohmie.io";
  return supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
    },
  });
}
