// RevenueCat Web Billing (Stripe) wrapper for Ohmie web app (D-1875).
//
// CRITICAL: iOS (`PurchaseManager.revenueCatAppUserID(from:)`) registers Supabase user UUIDs
// in UPPERCASE. RevenueCat App User IDs are case-sensitive, so Web Billing MUST always normalize
// `supabaseUserId.trim().toUpperCase()` to share the single `"Ohmie Pro"` customer record.

import type { CustomerInfo, Offering, Package, Purchases } from "@revenuecat/purchases-js";

export const OHMIE_PRO_ENTITLEMENT_ID = "Ohmie Pro";

export function normalizeRevenueCatAppUserId(supabaseUserId: string): string {
  const normalized = supabaseUserId.trim().toUpperCase();
  if (!normalized) {
    throw new Error("Supabase user ID is required to initialize RevenueCat Web Billing.");
  }
  return normalized;
}

export function hasOhmieProEntitlement(info: Pick<CustomerInfo, "entitlements"> | null | undefined): boolean {
  return Boolean(info?.entitlements?.active?.[OHMIE_PRO_ENTITLEMENT_ID]);
}

export interface WebBillingSession {
  appUserId: string;
  getCustomerInfo(): Promise<CustomerInfo>;
  hasPro(): Promise<boolean>;
  getDefaultOffering(): Promise<Offering | null>;
  purchasePackage(rcPackage: Package, customerEmail?: string): Promise<CustomerInfo>;
  getManagementURL(): Promise<string | null>;
}

let activeInstance: Purchases | null = null;
let activeUserId: string | null = null;

async function ensurePurchasesInstance(apiKey: string, appUserId: string): Promise<Purchases> {
  if (!activeInstance || activeUserId !== appUserId) {
    // Dynamic import keeps @revenuecat/purchases-js (which calls crypto.randomUUID() at module eval)
    // out of Cloudflare Workers global SSR scope.
    const { Purchases: PurchasesSdk } = await import("@revenuecat/purchases-js");
    activeInstance = PurchasesSdk.configure({ apiKey, appUserId });
    activeUserId = appUserId;
  }
  return activeInstance;
}

export function configureWebBilling(supabaseUserId: string): WebBillingSession {
  const apiKey = process.env.NEXT_PUBLIC_REVENUECAT_WEB_API_KEY;
  if (!apiKey) {
    throw new Error("NEXT_PUBLIC_REVENUECAT_WEB_API_KEY is not configured.");
  }
  const appUserId = normalizeRevenueCatAppUserId(supabaseUserId);

  return {
    appUserId,
    async getCustomerInfo() {
      const instance = await ensurePurchasesInstance(apiKey, appUserId);
      return instance.getCustomerInfo();
    },
    async hasPro() {
      const instance = await ensurePurchasesInstance(apiKey, appUserId);
      const info = await instance.getCustomerInfo();
      return hasOhmieProEntitlement(info);
    },
    async getDefaultOffering() {
      const instance = await ensurePurchasesInstance(apiKey, appUserId);
      const offerings = await instance.getOfferings();
      return offerings.current ?? offerings.all["default"] ?? null;
    },
    async purchasePackage(rcPackage: Package, customerEmail?: string) {
      const instance = await ensurePurchasesInstance(apiKey, appUserId);
      const res = await instance.purchase({ rcPackage, customerEmail });
      return res.customerInfo;
    },
    async getManagementURL() {
      const instance = await ensurePurchasesInstance(apiKey, appUserId);
      const info = await instance.getCustomerInfo();
      return info.managementURL ?? null;
    },
  };
}

export function resetWebBillingSession(): void {
  activeInstance = null;
  activeUserId = null;
}
