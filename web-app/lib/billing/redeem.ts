// Unified code redemption client helpers for `/redeem`:
//   1. School / classroom invite codes (`public.redeem_org_invite_code` RPC)
//   2. Ohmie promo codes (`supabase/functions/redeem-code` Edge Function)
//
// Pure TypeScript with injectable `supabase` / `fetchImpl` for deterministic unit testing.

const DEFAULT_SUPABASE_URL = "https://jhgafhzojobqbiubqhef.supabase.co";
const MAX_CODE_LENGTH = 64;

export type RedeemKind = "promo" | "org";

export interface OrgRedeemRpcClient {
  rpc: (
    fn: string,
    args: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: { code?: string; message?: string } | null }>;
}

export interface OrgRedeemSuccess {
  ok: true;
  orgId: string;
  orgSlug: string;
  orgName: string;
  cohortId: string | null;
  role: string;
  expiresAt: string | null;
  grantsRcPromo: boolean;
  alreadyMember: boolean;
}

export type OrgRedeemErrorCode =
  | "unauthorized"
  | "not_found"
  | "expired"
  | "org_inactive"
  | "usage_limit"
  | "seat_limit"
  | "invalid"
  | "failed";

export interface OrgRedeemFailure {
  ok: false;
  code: OrgRedeemErrorCode;
  message: string;
}

export type OrgRedeemResult = OrgRedeemSuccess | OrgRedeemFailure;

export interface RedeemPromoCodeInput {
  rawCode: string;
  accessToken: string | null;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  fetchImpl?: typeof fetch;
}

export type PromoRedeemStatus =
  | "granted"
  | "already"
  | "invalid"
  | "expired"
  | "used_up"
  | "unauthorized"
  | "rate_limited"
  | "failed";

export type PromoRedeemResult =
  | {
      ok: true;
      status: "granted";
      grantedUntil: string | null;
      renewing: boolean;
      message: string;
    }
  | {
      ok: true;
      status: "already";
      grantedUntil: string | null;
      message: string;
    }
  | {
      ok: false;
      status: "invalid" | "expired" | "used_up" | "unauthorized" | "rate_limited" | "failed";
      message: string;
    };

/**
 * Reads ONLY `?promo=` from a query string or `URLSearchParams`.
 * Deliberately ignores `?code=` so Supabase Auth PKCE callback codes are never mistaken for promo codes.
 */
export function parsePromoQueryParam(search: string | URLSearchParams): string | null {
  const params = typeof search === "string" ? new URLSearchParams(search) : search;
  const raw = params.get("promo");
  if (raw === null) return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Normalizes a promo or school invite code to match `redeem-code/handler.ts` (`normaliseCode`)
 * and `redeem_org_invite_code`: trims, removes/collapses whitespace, uppercases, caps at 64 chars.
 */
export function normalizeRedeemCode(raw: string): string {
  return raw.trim().replace(/\s+/g, "").toUpperCase().slice(0, MAX_CODE_LENGTH);
}

/**
 * Heuristic tab selector for the unified `/redeem` input:
 * codes starting with `"OHMIE"` default to Ohmie promo codes, all others to school/org invites.
 */
export function guessRedeemKind(code: string): RedeemKind {
  return normalizeRedeemCode(code).startsWith("OHMIE") ? "promo" : "org";
}

function mapOrgRpcError(error: { code?: string; message?: string }): OrgRedeemFailure {
  const sqlstate = (error.code ?? "").trim().toUpperCase();
  const detail = (error.message ?? "").toLowerCase();

  if (sqlstate === "28000") {
    return {
      ok: false,
      code: "unauthorized",
      message: "Please sign in with an Ohmie account to join a school or classroom.",
    };
  }

  if (sqlstate === "P0002") {
    return {
      ok: false,
      code: "not_found",
      message: "We couldn't find that school invite code. Double-check the spelling and try again.",
    };
  }

  if (sqlstate === "22023") {
    if (detail.includes("expired")) {
      return {
        ok: false,
        code: "expired",
        message: "This school invite code has expired. Ask your instructor or school admin for a new one.",
      };
    }
    if (detail.includes("license") || detail.includes("not active")) {
      return {
        ok: false,
        code: "org_inactive",
        message: "This school's Ohmie license is not active. Contact your instructor or school admin.",
      };
    }
    if (detail.includes("usage limit")) {
      return {
        ok: false,
        code: "usage_limit",
        message: "This invite code has reached its usage limit. Ask your instructor for a new code.",
      };
    }
    if (detail.includes("seat limit")) {
      return {
        ok: false,
        code: "seat_limit",
        message: "This school has reached its seat limit. Contact your school admin to add more seats.",
      };
    }
    return {
      ok: false,
      code: "invalid",
      message: "That school invite code isn't valid. Double-check the spelling and try again.",
    };
  }

  return {
    ok: false,
    code: "failed",
    message: "We couldn't redeem that school invite code right now. Please try again.",
  };
}

export async function redeemOrgInviteCode(
  supabase: OrgRedeemRpcClient,
  rawCode: string,
): Promise<OrgRedeemResult> {
  const normalized = normalizeRedeemCode(rawCode);
  if (!normalized) {
    return {
      ok: false,
      code: "invalid",
      message: "Please enter a school or classroom invite code.",
    };
  }

  let data: unknown;
  let error: { code?: string; message?: string } | null;
  try {
    const res = await supabase.rpc("redeem_org_invite_code", { p_code: normalized });
    data = res.data;
    error = res.error;
  } catch {
    return {
      ok: false,
      code: "failed",
      message: "We couldn't reach Ohmie to redeem your school invite code. Please try again.",
    };
  }

  if (error) {
    return mapOrgRpcError(error);
  }

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return {
      ok: false,
      code: "failed",
      message: "Unexpected response while redeeming your school invite code. Please try again.",
    };
  }

  const row = data as Record<string, unknown>;
  if (typeof row.org_id !== "string" || typeof row.org_name !== "string") {
    return {
      ok: false,
      code: "failed",
      message: "Unexpected response while redeeming your school invite code. Please try again.",
    };
  }

  return {
    ok: true,
    orgId: row.org_id,
    orgSlug: typeof row.org_slug === "string" ? row.org_slug : "",
    orgName: row.org_name,
    cohortId: typeof row.cohort_id === "string" ? row.cohort_id : null,
    role: typeof row.role === "string" ? row.role : "student",
    expiresAt: typeof row.expires_at === "string" ? row.expires_at : null,
    grantsRcPromo: row.grants_rc_promo === true,
    alreadyMember: row.already_member === true,
  };
}

async function parseJsonSafe(response: Response): Promise<Record<string, unknown>> {
  try {
    const parsed = await response.json();
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Non-JSON error body.
  }
  return {};
}

export async function redeemPromoCode(input: RedeemPromoCodeInput): Promise<PromoRedeemResult> {
  const normalized = normalizeRedeemCode(input.rawCode);
  if (!normalized) {
    return {
      ok: false,
      status: "invalid",
      message: "Please enter a promo code.",
    };
  }

  const token = input.accessToken?.trim() ?? "";
  if (!token) {
    return {
      ok: false,
      status: "unauthorized",
      message: "Please sign in with a confirmed Ohmie email address to redeem this code.",
    };
  }

  const baseUrl = (
    input.supabaseUrl ??
    process.env.NEXT_PUBLIC_SUPABASE_URL ??
    DEFAULT_SUPABASE_URL
  ).replace(/\/+$/, "");
  const anonKey = input.supabaseAnonKey ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  const fetchFn = input.fetchImpl ?? globalThis.fetch;

  let response: Response;
  try {
    response = await fetchFn(`${baseUrl}/functions/v1/redeem-code`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: anonKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ code: normalized }),
    });
  } catch {
    return {
      ok: false,
      status: "failed",
      message: "Could not reach Ohmie to redeem your code. Check your connection and try again.",
    };
  }

  const payload = await parseJsonSafe(response);

  if (response.status === 401) {
    return {
      ok: false,
      status: "unauthorized",
      message:
        "Please sign in again — and make sure your email address is confirmed — before redeeming this code.",
    };
  }

  if (response.status === 429) {
    return {
      ok: false,
      status: "rate_limited",
      message: "Too many redemption attempts. Please wait a few minutes and try again.",
    };
  }

  if (!response.ok) {
    return {
      ok: false,
      status: "failed",
      message: "We couldn't redeem that promo code right now. Please try again in a moment.",
    };
  }

  const result = typeof payload.result === "string" ? payload.result : "";
  const grantedUntil = typeof payload.granted_until === "string" ? payload.granted_until : null;

  switch (result) {
    case "granted": {
      const renewing = payload.renewing === true;
      return {
        ok: true,
        status: "granted",
        grantedUntil,
        renewing,
        message: renewing
          ? "Ohmie Pro has been added to your account. Note: your existing store subscription is still set to auto-renew — cancel it in your store settings so you aren't billed twice."
          : "Ohmie Pro is now active on your account!",
      };
    }
    case "already":
      return {
        ok: true,
        status: "already",
        grantedUntil,
        message: grantedUntil
          ? "You've already redeemed this promo code on your account."
          : "Your account already has active Ohmie Pro access.",
      };
    case "invalid":
      return {
        ok: false,
        status: "invalid",
        message: "That promo code isn't valid. Double-check the spelling and try again.",
      };
    case "expired":
      return {
        ok: false,
        status: "expired",
        message: "This promo code has expired.",
      };
    case "used_up":
      return {
        ok: false,
        status: "used_up",
        message: "This promo code has already reached its maximum number of redemptions.",
      };
    case "rate_limited":
      return {
        ok: false,
        status: "rate_limited",
        message: "Too many redemption attempts. Please wait a few minutes and try again.",
      };
    default:
      return {
        ok: false,
        status: "failed",
        message: "We couldn't redeem that promo code right now. Please try again.",
      };
  }
}
