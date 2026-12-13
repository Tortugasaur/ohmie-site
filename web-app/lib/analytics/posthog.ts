"use client";

// PostHog US Cloud wrapper aligned with ohmie-brain D-1419, D-1831, and D-1876:
//   - Session recording OFF, autocapture OFF, person_profiles: "identified_only"
//   - Identified by Supabase user ID on sign-in, and reset on sign-out (shared school computers)
//   - Every interactive control logs static screen + control names (never learner free text)

import posthog from "posthog-js";

const POSTHOG_HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com";
const POSTHOG_KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY ?? "";

let initialized = false;

export function initPostHog(): void {
  if (initialized || typeof window === "undefined" || !POSTHOG_KEY) return;
  posthog.init(POSTHOG_KEY, {
    api_host: POSTHOG_HOST,
    person_profiles: "identified_only",
    autocapture: false,
    capture_pageview: true,
    capture_pageleave: true,
    disable_session_recording: true,
    ip: false,
  });
  initialized = true;
}

export function identifyLearner(
  supabaseUserId: string,
  traits: Record<string, string | number | boolean> = {},
): void {
  initPostHog();
  if (!initialized) return;
  posthog.identify(supabaseUserId.trim().toLowerCase(), {
    platform: "web",
    ...traits,
  });
}

export function resetLearnerIdentity(): void {
  if (!initialized) return;
  posthog.reset();
}

export function trackInteraction(
  screen: string,
  control: string,
  extra: Record<string, string | number | boolean> = {},
): void {
  initPostHog();
  if (!initialized) return;
  posthog.capture("UI.interaction", {
    platform: "web",
    screen,
    control,
    ...extra,
  });
}

export function trackEvent(
  eventName: string,
  properties: Record<string, string | number | boolean> = {},
): void {
  initPostHog();
  if (!initialized) return;
  posthog.capture(eventName, {
    platform: "web",
    ...properties,
  });
}
