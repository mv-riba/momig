// What needs a paid plan in Momig, and whether she has it right now. Pure and framework-free (unit-tested).
//
// Plans (decided 27 Nov 2026):
//  • Momig Plus — €2.99/month or €29.90/year. Its own features come later.
//  • Bebig Plus — Bebig's own plan. The walk tracker is a Bebig Plus feature, so walks from Bebig need it…
//  • …or the Bebig + Momig bundle — €3.99/month or €39.90/year, which includes both.
// Momig Plus on its own does not unlock walks from Bebig.
// Early access: every paid feature is free until early_access_until (1 Jan 2027 00:00 Helsinki, the Bebig Plus
// launch). The server's value wins over the build's fallback, so the date can be moved in the SQL editor.
// Anything she has already logged (including walks already brought in) is never behind a paywall.

export type Feature = 'bebig_walks';

export const PRICES = {
  momig: { monthly: '€2.99', yearly: '€29.90' },
  bundle: { monthly: '€3.99', yearly: '€39.90' },
  yearly_note: '2 months free',
};
export const BUNDLE_LINE = `${PRICES.bundle.monthly} a month, or ${PRICES.bundle.yearly} a year (${PRICES.yearly_note})`;

/** Momig's plus_status() (supabase/migrations/0001_init.sql), cached on the device. */
export interface MomigPlusStatus {
  plus: boolean; early_access: boolean; early_access_until: string | null;
  plan: 'plus' | 'bundle' | null; source: string | null; status: string | null; expires_at: string | null;
  checked_at: string;
}
/** The part of Bebig's plus_status(b) that matters here: her best plan across the babies she's a member of. */
export interface BebigPlusStatus {
  early_access_until: string | null;
  paid: boolean;                 // a trial, promo or paid plan (not early access)
  expires_at: string | null;
  checked_at: string;
}

export type Unlock = 'early_access' | 'bundle' | 'bebig_plus';
export interface Access { allowed: boolean; by: Unlock | null; early_access_until: string | null }

const after = (iso: string | null | undefined, now: number) => !!iso && Date.parse(iso) > now;
const activeUntil = (expires: string | null | undefined, now: number) => expires == null || after(expires, now);

/** The early-access end that applies: the server's (Momig, then Bebig), else the build's. */
export function earlyAccessEnd(momig: MomigPlusStatus | null | undefined, bebig: BebigPlusStatus | null | undefined, fallback?: string | null): string | null {
  return momig?.early_access_until ?? bebig?.early_access_until ?? (fallback || null);
}

/** Everything is re-checked against the clock, so an ended plan or early access locks offline too. */
export function access(f: Feature, now: number, momig: MomigPlusStatus | null | undefined, bebig: BebigPlusStatus | null | undefined, fallback?: string | null): Access {
  void f; // one gated feature today; kept per feature so Momig Plus features can join later
  const ea = earlyAccessEnd(momig, bebig, fallback);
  if (after(ea, now)) return { allowed: true, by: 'early_access', early_access_until: ea };
  const bundle = momig?.plan === 'bundle' && !!momig.source && activeUntil(momig.expires_at, now) && momig.status !== 'expired' && momig.status !== 'refunded';
  if (bundle) return { allowed: true, by: 'bundle', early_access_until: ea };
  if (bebig?.paid && activeUntil(bebig.expires_at, now)) return { allowed: true, by: 'bebig_plus', early_access_until: ea };
  return { allowed: false, by: null, early_access_until: ea };
}

/** Bebig answers per baby (one plan per family). Combine her babies' answers into one. */
export function combineBebigPlus(rows: any[], now: number): BebigPlusStatus | null {
  const ok = rows.filter(r => r && typeof r === 'object');
  if (!ok.length) return null;
  const paid = ok.filter(r => r.source && activeUntil(r.expires_at, now) && r.status !== 'expired' && r.status !== 'refunded');
  // the plan that lasts longest (no end date counts as longest)
  const best = paid.sort((a, b) => (a.expires_at == null ? -1 : b.expires_at == null ? 1 : Date.parse(b.expires_at) - Date.parse(a.expires_at)))[0];
  return {
    early_access_until: ok.find(r => r.early_access_until)?.early_access_until ?? null,
    paid: !!best, expires_at: best ? best.expires_at ?? null : null,
    checked_at: new Date(now).toISOString(),
  };
}

/** "31 December" for an end of 1 Jan 00:00: the last day that's still included. */
export function lastIncludedDay(iso: string, timeZone: string): string {
  return new Date(Date.parse(iso) - 1).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone });
}
