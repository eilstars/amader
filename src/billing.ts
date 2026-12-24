import { Platform } from 'react-native';
import Purchases, { PURCHASES_ERROR_CODE } from 'react-native-purchases';
import { PlanId } from './plan';

/**
 * Store payments through RevenueCat: the App Store on iPhone, Google Play on Android, and RevenueCat's
 * web checkout on the web. The store knows the family by its random folder id, never by its join code, so one
 * plan covers everyone at the table whoever paid. RevenueCat then tells our server (supabase/functions/
 * billing-webhook), which sets families.paid_until. The phone never sets it itself.
 *
 * Keys come from the RevenueCat dashboard: EXPO_PUBLIC_RC_IOS_KEY, EXPO_PUBLIC_RC_ANDROID_KEY, EXPO_PUBLIC_RC_WEB_KEY.
 * Without the key for this platform, buying says plainly that payments aren't open yet.
 */
const KEY = Platform.select({
  ios: process.env.EXPO_PUBLIC_RC_IOS_KEY,
  android: process.env.EXPO_PUBLIC_RC_ANDROID_KEY,
  default: process.env.EXPO_PUBLIC_RC_WEB_KEY,
});

export type BuyResult = { ok: true } | { ok: false; cancelled?: boolean; message: string };

let configuredFor: string | null = null;

/** The store's name for a family. */
export function storeUserId(folder: string): string {
  return `family:${folder}`;
}

function setUp(folder: string): boolean {
  if (!KEY) return false;
  const id = storeUserId(folder);
  if (configuredFor === id) return true;
  if (configuredFor) Purchases.logIn(id).catch(() => undefined);
  else Purchases.configure({ apiKey: KEY, appUserID: id });
  configuredFor = id;
  return true;
}

export const paymentsOpen = !!KEY;

/** The store's own price for each plan, in the phone's currency, when the store can say. */
export async function storePrices(folder: string): Promise<Partial<Record<PlanId, string>>> {
  if (!setUp(folder)) return {};
  try {
    const offering = (await Purchases.getOfferings()).current;
    return { annual: offering?.annual?.product.priceString, monthly: offering?.monthly?.product.priceString };
  } catch {
    return {};
  }
}

export async function buy(folder: string, plan: PlanId): Promise<BuyResult> {
  if (!setUp(folder)) return { ok: false, message: "Payments open when Amader is in the App Store and Google Play. Until then the family keeps everything for free." };
  try {
    const offering = (await Purchases.getOfferings()).current;
    const pack = plan === 'annual' ? offering?.annual : offering?.monthly;
    if (!pack) return { ok: false, message: "The store didn't answer. Check the connection and try again." };
    await Purchases.purchasePackage(pack);
    return { ok: true };
  } catch (e) {
    const err = e as { userCancelled?: boolean | null; code?: string; message?: string };
    if (err.userCancelled || err.code === PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR) return { ok: false, cancelled: true, message: '' };
    return { ok: false, message: err.message || 'The purchase did not go through. Nothing was charged.' };
  }
}

/** For a new phone or a reinstall: asks the store for a plan bought before. */
export async function restore(folder: string): Promise<BuyResult> {
  if (!setUp(folder)) return { ok: false, message: 'Payments are not open yet.' };
  try {
    const info = await Purchases.restorePurchases();
    return Object.keys(info.entitlements.active).length ? { ok: true } : { ok: false, message: 'No plan found for this store account.' };
  } catch (e) {
    return { ok: false, message: (e as Error).message || 'Could not reach the store.' };
  }
}
