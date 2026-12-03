// Open Food Facts (open database, ODbL; https://world.openfoodfacts.org) for packaged food.
// Only what she types in the search box is sent, and only when she taps "Search packaged food" (their search is
// rate-limited, so never on every keystroke). No account, nothing about her. Results without calories are left out.
import type { DbFood } from './fooddb';

export const OFF_ORIGIN = 'https://world.openfoodfacts.org';
const FIELDS = 'code,product_name,product_name_en,brands,nutriments,serving_quantity,serving_size';

/** One search result → a DbFood, or null if it has no usable calories. Pure (unit-tested). */
export function fromOff(p: any): DbFood | null {
  const name = String(p?.product_name_en || p?.product_name || '').replace(/\s+/g, ' ').trim();
  const n = p?.nutriments ?? {};
  let kcal = Number(n['energy-kcal_100g']);
  if (!Number.isFinite(kcal) && Number.isFinite(Number(n['energy_100g']))) kcal = Number(n['energy_100g']) / 4.184; // kJ → kcal
  if (!name || !Number.isFinite(kcal) || kcal < 0 || kcal > 1000) return null;
  const sq = Number(p?.serving_quantity);
  const portion = Number.isFinite(sq) && sq > 0 && sq <= 2000 ? { label: String(p?.serving_size || `${Math.round(sq)} g`).slice(0, 40), grams: Math.round(sq) } : null;
  const brand = String(p?.brands ?? '').split(',')[0].trim() || undefined;
  return { name: name.slice(0, 120), kcal100: Math.round(kcal), portion, brand, from: 'packaged' };
}

export async function searchPackaged(q: string, signal?: AbortSignal): Promise<DbFood[]> {
  const terms = q.trim().slice(0, 80); if (terms.length < 2) return [];
  const url = `${OFF_ORIGIN}/cgi/search.pl?search_terms=${encodeURIComponent(terms)}&search_simple=1&action=process&json=1&page_size=15&fields=${FIELDS}`;
  const r = await fetch(url, { signal });
  if (r.status === 429) throw new Error('Packaged food search is busy. Try again in a minute.');
  if (!r.ok) throw new Error('Couldn’t search packaged food. Check your connection and try again.');
  const j = await r.json();
  const seen = new Set<string>();
  return (j?.products ?? []).map(fromOff).filter((f: DbFood | null): f is DbFood => {
    if (!f) return false; const k = `${f.name}|${f.brand ?? ''}`.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true;
  }).slice(0, 10);
}
