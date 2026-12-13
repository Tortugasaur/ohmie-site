import { describe, expect, it } from "vitest";
import {
  OHMIE_PRO_ENTITLEMENT_ID,
  hasOhmieProEntitlement,
  normalizeRevenueCatAppUserId,
} from "./revenuecat";

describe("RevenueCat Web Billing identity & entitlement helpers", () => {
  it("normalizes Supabase UUIDs to UPPERCASE matching iOS PurchaseManager", () => {
    expect(
      normalizeRevenueCatAppUserId(" 40f36b10-9cc8-4b72-87b3-ea5ce8272d49 "),
    ).toBe("40F36B10-9CC8-4B72-87B3-EA5CE8272D49");
  });

  it("throws on empty user IDs so anonymous web visitors never initialize RC billing", () => {
    expect(() => normalizeRevenueCatAppUserId("   ")).toThrow();
  });

  it("checks the exact 'Ohmie Pro' entitlement key", () => {
    expect(OHMIE_PRO_ENTITLEMENT_ID).toBe("Ohmie Pro");
    expect(
      hasOhmieProEntitlement({
        entitlements: { active: { "Ohmie Pro": {} as never }, all: {} },
      }),
    ).toBe(true);
    expect(
      hasOhmieProEntitlement({
        entitlements: { active: {}, all: {} },
      }),
    ).toBe(false);
    expect(hasOhmieProEntitlement(null)).toBe(false);
  });
});
