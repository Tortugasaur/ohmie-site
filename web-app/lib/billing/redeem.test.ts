import { describe, expect, it, vi } from "vitest";
import {
  guessRedeemKind,
  normalizeRedeemCode,
  parsePromoQueryParam,
  redeemOrgInviteCode,
  redeemPromoCode,
  type OrgRedeemRpcClient,
} from "./redeem";

function mockJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("parsePromoQueryParam", () => {
  it("reads ?promo= from query strings and URLSearchParams", () => {
    expect(parsePromoQueryParam("?promo=OHMIE-SPRING26")).toBe("OHMIE-SPRING26");
    expect(parsePromoQueryParam("promo=  ohmie2026  ")).toBe("ohmie2026");
    expect(parsePromoQueryParam(new URLSearchParams({ promo: "MIT-EE101" }))).toBe("MIT-EE101");
  });

  it("ignores ?code= to protect Supabase Auth PKCE callback codes", () => {
    expect(parsePromoQueryParam("?code=pkce-auth-code-12345")).toBeNull();
    expect(parsePromoQueryParam(new URLSearchParams({ code: "pkce-auth-code-12345" }))).toBeNull();
    expect(parsePromoQueryParam("?code=pkce-xyz&promo=OHMIE2026")).toBe("OHMIE2026");
  });

  it("returns null for missing or whitespace-only ?promo=", () => {
    expect(parsePromoQueryParam("")).toBeNull();
    expect(parsePromoQueryParam("?promo=   ")).toBeNull();
    expect(parsePromoQueryParam("?next=/home")).toBeNull();
  });
});

describe("normalizeRedeemCode & guessRedeemKind", () => {
  it("trims, collapses whitespace, uppercases, and caps at 64 chars", () => {
    expect(normalizeRedeemCode("  ohmie - 2026 \t ")).toBe("OHMIE-2026");
    expect(normalizeRedeemCode("a".repeat(80))).toHaveLength(64);
    expect(normalizeRedeemCode("a".repeat(80))).toBe("A".repeat(64));
  });

  it("guesses promo when normalized code starts with OHMIE, otherwise org", () => {
    expect(guessRedeemKind("ohmie-campus-2026")).toBe("promo");
    expect(guessRedeemKind("  OHMIE2026  ")).toBe("promo");
    expect(guessRedeemKind("MIT-EE101")).toBe("org");
    expect(guessRedeemKind("stanford-fall26")).toBe("org");
  });
});

describe("redeemOrgInviteCode", () => {
  it("returns invalid without calling rpc when the code is blank", async () => {
    const rpc = vi.fn();
    const res = await redeemOrgInviteCode({ rpc }, "   ");
    expect(res).toEqual({
      ok: false,
      code: "invalid",
      message: "Please enter a school or classroom invite code.",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("maps successful JSONB payload and sends normalized p_code", async () => {
    const rpc = vi.fn<OrgRedeemRpcClient["rpc"]>().mockResolvedValue({
      data: {
        org_id: "org-123",
        org_slug: "mit-ee",
        org_name: "MIT Electrical Engineering",
        cohort_id: "cohort-fall26",
        role: "student",
        expires_at: "2027-06-01T00:00:00Z",
        grants_rc_promo: true,
        already_member: false,
      },
      error: null,
    });

    const res = await redeemOrgInviteCode({ rpc }, "  mit - ee101 ");
    expect(rpc).toHaveBeenCalledWith("redeem_org_invite_code", { p_code: "MIT-EE101" });
    expect(res).toEqual({
      ok: true,
      orgId: "org-123",
      orgSlug: "mit-ee",
      orgName: "MIT Electrical Engineering",
      cohortId: "cohort-fall26",
      role: "student",
      expiresAt: "2027-06-01T00:00:00Z",
      grantsRcPromo: true,
      alreadyMember: false,
    });
  });

  it("maps every Postgres SQLSTATE error cleanly", async () => {
    const cases: Array<{
      error: { code?: string; message?: string };
      expectedCode: string;
    }> = [
      { error: { code: "28000", message: "Authentication required" }, expectedCode: "unauthorized" },
      { error: { code: "P0002", message: "Invite code not found" }, expectedCode: "not_found" },
      { error: { code: "22023", message: "Invite code has expired" }, expectedCode: "expired" },
      {
        error: { code: "22023", message: "Organization license is not active" },
        expectedCode: "org_inactive",
      },
      {
        error: { code: "22023", message: "Invite code has reached its usage limit" },
        expectedCode: "usage_limit",
      },
      {
        error: { code: "22023", message: "Organization seat limit reached" },
        expectedCode: "seat_limit",
      },
      { error: { code: "22023", message: "Invite code is required" }, expectedCode: "invalid" },
      { error: { code: "XX000", message: "Unexpected DB error" }, expectedCode: "failed" },
    ];

    for (const tc of cases) {
      const rpc = vi.fn<OrgRedeemRpcClient["rpc"]>().mockResolvedValue({
        data: null,
        error: tc.error,
      });
      const res = await redeemOrgInviteCode({ rpc }, "SCHOOL-CODE");
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.code).toBe(tc.expectedCode);
        expect(res.message.length).toBeGreaterThan(0);
      }
    }
  });

  it("returns failed when rpc throws unexpectedly", async () => {
    const rpc = vi.fn<OrgRedeemRpcClient["rpc"]>().mockRejectedValue(new Error("Socket closed"));
    const res = await redeemOrgInviteCode({ rpc }, "SCHOOL-CODE");
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe("failed");
  });
});

describe("redeemPromoCode", () => {
  it("rejects empty codes and missing access tokens before any network call", async () => {
    const fetchMock = vi.fn<typeof fetch>();

    const emptyRes = await redeemPromoCode({
      rawCode: "   ",
      accessToken: "jwt",
      fetchImpl: fetchMock,
    });
    expect(emptyRes.ok).toBe(false);
    expect(emptyRes.status).toBe("invalid");

    const unauthRes = await redeemPromoCode({
      rawCode: "OHMIE2026",
      accessToken: null,
      fetchImpl: fetchMock,
    });
    expect(unauthRes.ok).toBe(false);
    expect(unauthRes.status).toBe("unauthorized");

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("handles granted response with renewing=false and renewing=true warning", async () => {
    const fetchPlain = vi.fn<typeof fetch>().mockResolvedValue(
      mockJsonResponse({
        result: "granted",
        granted_until: "2027-12-13T00:00:00.000Z",
        renewing: false,
      }),
    );

    const plainRes = await redeemPromoCode({
      rawCode: "  ohmie - 2026 ",
      accessToken: "jwt-123",
      supabaseUrl: "https://example.supabase.co/",
      supabaseAnonKey: "anon-key",
      fetchImpl: fetchPlain,
    });

    expect(fetchPlain).toHaveBeenCalledWith("https://example.supabase.co/functions/v1/redeem-code", {
      method: "POST",
      headers: {
        Authorization: "Bearer jwt-123",
        apikey: "anon-key",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ code: "OHMIE-2026" }),
    });
    expect(plainRes).toEqual({
      ok: true,
      status: "granted",
      grantedUntil: "2027-12-13T00:00:00.000Z",
      renewing: false,
      message: expect.any(String),
    });

    const fetchRenewing = vi.fn<typeof fetch>().mockResolvedValue(
      mockJsonResponse({
        result: "granted",
        granted_until: "2028-01-13T00:00:00.000Z",
        renewing: true,
      }),
    );

    const renewingRes = await redeemPromoCode({
      rawCode: "OHMIE-2026",
      accessToken: "jwt-123",
      fetchImpl: fetchRenewing,
    });
    expect(renewingRes.ok).toBe(true);
    if (renewingRes.ok && renewingRes.status === "granted") {
      expect(renewingRes.grantedUntil).toBe("2028-01-13T00:00:00.000Z");
      expect(renewingRes.renewing).toBe(true);
      expect(renewingRes.message.toLowerCase()).toContain("auto-renew");
    }
  });

  it("maps already, invalid, expired, and used_up 200 responses", async () => {
    const alreadyRes = await redeemPromoCode({
      rawCode: "OHMIE-2026",
      accessToken: "jwt",
      fetchImpl: vi.fn<typeof fetch>().mockResolvedValue(
        mockJsonResponse({ result: "already", granted_until: "2027-11-01T00:00:00.000Z" }),
      ),
    });
    expect(alreadyRes.ok).toBe(true);
    expect(alreadyRes.status).toBe("already");
    if (alreadyRes.ok && alreadyRes.status === "already") {
      expect(alreadyRes.grantedUntil).toBe("2027-11-01T00:00:00.000Z");
    }

    for (const outcome of ["invalid", "expired", "used_up"] as const) {
      const res = await redeemPromoCode({
        rawCode: "OHMIE-2026",
        accessToken: "jwt",
        fetchImpl: vi.fn<typeof fetch>().mockResolvedValue(mockJsonResponse({ result: outcome })),
      });
      expect(res.ok).toBe(false);
      expect(res.status).toBe(outcome);
    }
  });

  it("maps 401 (with email confirmation notice), 429, 400/403/500, and network errors", async () => {
    const res401 = await redeemPromoCode({
      rawCode: "OHMIE-2026",
      accessToken: "jwt",
      fetchImpl: vi.fn<typeof fetch>().mockResolvedValue(
        mockJsonResponse({ result: "unauthorized" }, 401),
      ),
    });
    expect(res401.ok).toBe(false);
    expect(res401.status).toBe("unauthorized");
    expect(res401.message.toLowerCase()).toContain("email");

    const res429 = await redeemPromoCode({
      rawCode: "OHMIE-2026",
      accessToken: "jwt",
      fetchImpl: vi.fn<typeof fetch>().mockResolvedValue(
        mockJsonResponse({ result: "rate_limited" }, 429),
      ),
    });
    expect(res429.ok).toBe(false);
    expect(res429.status).toBe("rate_limited");

    for (const status of [400, 403, 500, 503]) {
      const resErr = await redeemPromoCode({
        rawCode: "OHMIE-2026",
        accessToken: "jwt",
        fetchImpl: vi.fn<typeof fetch>().mockResolvedValue(
          mockJsonResponse({ result: "failed" }, status),
        ),
      });
      expect(resErr.ok).toBe(false);
      expect(resErr.status).toBe("failed");
    }

    const netRes = await redeemPromoCode({
      rawCode: "OHMIE-2026",
      accessToken: "jwt",
      fetchImpl: vi.fn<typeof fetch>().mockRejectedValue(new TypeError("Network down")),
    });
    expect(netRes.ok).toBe(false);
    expect(netRes.status).toBe("failed");
  });
});
