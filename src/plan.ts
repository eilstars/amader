import { Role } from './types';

/**
 * The plan: one subscription covers the whole family, paid by whoever looks after the parent.
 * The parent never sees a price. When the free trial ends without a plan, plates and hearts keep working;
 * only the Sunday report (and suggesting a step from it) waits for the plan, for caregivers. Prices are set in the stores,
 * these are the words the app shows next to them.
 */
export const TRIAL_DAYS = 14;

export const PLANS = {
  annual: { id: 'annual', price: '$59', per: 'year', perMonth: '$4.92' },
  monthly: { id: 'monthly', price: '$7.99', per: 'month', perMonth: '$7.99' },
} as const;
export type PlanId = keyof typeof PLANS;

export type Access = { state: 'trial'; daysLeft: number } | { state: 'paid'; until: Date } | { state: 'ended' };

const DAY = 86_400_000;

/** Where a family stands: in the free trial, paid up, or past the trial. */
export function accessFor(family: { createdAt?: string | null; paidUntil?: string | null } | null | undefined, now = new Date()): Access {
  const paid = family?.paidUntil ? new Date(family.paidUntil) : null;
  if (paid && paid.getTime() > now.getTime()) return { state: 'paid', until: paid };
  // A family without a start date (the sample, or an older server) is treated as just starting.
  const start = family?.createdAt ? new Date(family.createdAt).getTime() : now.getTime();
  const left = Math.ceil((start + TRIAL_DAYS * DAY - now.getTime()) / DAY);
  return left > 0 ? { state: 'trial', daysLeft: Math.min(TRIAL_DAYS, left) } : { state: 'ended' };
}

/** True when this person should see the plan screen in place of the Sunday report. Never the parent. */
export function reportLocked(access: Access, role: Role | undefined): boolean {
  return access.state === 'ended' && role !== 'parent';
}

/** True in the last days of the trial, when the caregiver's home quietly says how many days are left. */
export function trialEnding(access: Access, role: Role | undefined): boolean {
  return access.state === 'trial' && access.daysLeft <= 3 && role !== 'parent';
}

/** The renewal terms shown right next to the button, as store rules and auto-renewal laws ask. */
export function renewalTerms(plan: PlanId): string {
  const p = PLANS[plan];
  return `${p.price} a ${p.per}, renews automatically until you cancel. Cancel any time in your phone's subscription settings, at least 24 hours before the next renewal.`;
}
