// Food databases: a built-in one (USDA FoodData Central, public domain; public/foods-usda.json, made by
// scripts/usda-foods.mjs) for everyday and home-cooked foods, and Open Food Facts (lib/off.ts) for packaged food.
// Pure parts (search, portions, the USDA conversion) are unit-tested. All calories here are estimates and the app
// says so; she can always change the number.

/** A food from a database: calories per 100 g and one typical portion. */
export interface DbFood {
  name: string;
  kcal100: number;                 // kcal per 100 g (or 100 ml)
  portion: { label: string; grams: number } | null; // a typical portion, e.g. "1 cup" = 240 g
  brand?: string;                  // packaged food (Open Food Facts)
  from: 'usda' | 'packaged';
}

// ---------- rough portions ----------
export type Size = 'small' | 'medium' | 'large';
export const SIZES: { value: Size; label: string; factor: number }[] = [
  { value: 'small', label: 'Small', factor: 0.6 }, { value: 'medium', label: 'Medium', factor: 1 }, { value: 'large', label: 'Large', factor: 1.5 },
];
/** With no typical portion known, "medium" is 100 g. */
export const DEFAULT_PORTION = { label: '100 g', grams: 100 };

/** Grams and kcal for a rough size, kcal rounded to 5 (it's an estimate) and within what Momig stores (0–5000). */
export function portionOf(f: Pick<DbFood, 'kcal100' | 'portion'>, size: Size): { grams: number; kcal: number } {
  const p = f.portion ?? DEFAULT_PORTION;
  const grams = Math.round(p.grams * SIZES.find(s => s.value === size)!.factor);
  const kcal = Math.min(5000, Math.max(0, Math.round((f.kcal100 * grams) / 100 / 5) * 5));
  return { grams, kcal };
}
/** "about 1 cup (240 g)" for medium; "about 145 g" for small or large. */
export function portionText(f: Pick<DbFood, 'kcal100' | 'portion'>, size: Size): string {
  const p = f.portion ?? DEFAULT_PORTION; const { grams } = portionOf(f, size);
  if (size === 'medium' && p.label !== `${p.grams} g` && p.label !== 'a typical portion') return `about ${p.label} (${grams} g)`;
  return `about ${grams} g`;
}

// ---------- search ----------
const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
const words = (s: string) => norm(s).split(/[^a-z0-9]+/).filter(Boolean);
/** Simple plural folding so "bananas" finds "Banana" and "eggs" finds "Egg". */
const stem = (w: string) => (w.length > 3 && w.endsWith('ies') ? w.slice(0, -3) + 'y' : w.length > 4 && /(ches|shes|oes)$/.test(w) ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);

/** USDA names are American; she may type British or international words. Each maps to words USDA uses. */
export const SYNONYMS: Record<string, string[]> = {
  porridge: ['oatmeal'], yoghurt: ['yogurt'], crisp: ['chip'], biscuit: ['cookie', 'cracker'], courgette: ['zucchini'],
  aubergine: ['eggplant'], prawn: ['shrimp'], mince: ['ground'], coriander: ['cilantro'], rocket: ['arugula'],
  jam: ['jelly', 'jam'], sweet: ['candy'], muesli: ['granola', 'muesli'],
  semi: ['reduced'], skimmed: ['nonfat', 'skim'], mangetout: ['snow'], beetroot: ['beet'], swede: ['rutabaga'],
  'spring onion': ['scallion', 'green onion'], squash: ['juice'], fizzy: ['soft drink', 'soda'], aubergines: ['eggplant'],
};
/** Words USDA uses for the generic, everyday version of a food. "NFS" = not further specified. */
const PLAIN = /\bplain\b|\braw\b|\bcooked\b|\bboiled\b|\bscrambled\b|\bregular\b/i;
/** Typed as-is, these mean something else in USDA names (an apple "crisp" is a pudding), so only the USDA word is searched. */
export const REPLACE: Record<string, string[]> = { crisps: ['chip'], chips: ['french', 'fried'] };
/** A few staples where USDA's list holds many near-equal versions: the most usual one first. */
const COMMON = /^(Bread, (white|whole wheat)\b|Egg, whole, (boiled|fried|scrambled)|Fish, salmon, (baked|cooked)|Milk, (whole|reduced fat|low fat)\b)/;
const STOP = new Set(['with', 'and', 'of', 'a', 'an', 'the', 'on', 'in', 'some', 'my']);

/** The name to show: USDA's "NFS" (not further specified) is jargon, so it goes. */
export const displayName = (name: string) => name.replace(/,\s*NFS(?=,|$)/g, '').replace(/\bNFS\b/g, 'unspecified').trim();

function alternatives(query: string): string[][] {
  // each typed word, or a known two-word phrase, becomes a set of alternatives (all must be matched)
  let q = norm(query).trim();
  const groups: string[][] = [];
  for (const phrase of Object.keys(SYNONYMS).filter(k => k.includes(' '))) if (q.includes(phrase)) { groups.push([phrase, ...SYNONYMS[phrase]].map(x => x.split(' ')[0])); q = q.replace(phrase, ' '); }
  for (const raw of words(q)) {
    if (STOP.has(raw)) continue;
    if (REPLACE[raw]) { groups.push(REPLACE[raw]); continue; }
    if (raw === 'toast' && !/french|melba|shrimp/.test(q)) { groups.push(['toasted']); continue; } // British toast = toasted bread
    const w = stem(raw); groups.push([w, ...(SYNONYMS[w] ?? [])].map(stem));
  }
  return groups;
}

/** Foods whose words start with every word she typed (or a synonym); the plain, everyday food first. */
export function searchFoods(foods: DbFood[], query: string, max = 8): DbFood[] {
  const q = alternatives(query); if (!q.length) return [];
  const all = rank(foods, q, max);
  // "toast with butter" → nothing has every word, so fall back to the first word ("toast") rather than nothing
  return all.length || q.length === 1 ? all : rank(foods, q.slice(0, 1), max);
}
function rank(foods: DbFood[], q: string[][], max: number): DbFood[] {
  const scored: { f: DbFood; s: number }[] = [];
  for (const f of foods) {
    const w = words(f.name).map(stem);
    if (!q.every(alts => alts.some(t => w.some(x => x.startsWith(t))))) continue;
    const head = words(f.name.split(',')[0]).map(stem);            // "Egg" in "Egg, whole, boiled"
    let s = w.length;                                              // shorter names first
    if (q[0].some(t => w[0]?.startsWith(t))) s -= 10;              // the main word first
    if (head.length === 1 && q[0].includes(head[0])) s -= 6;       // "Egg, …" before "Egg burrito"
    if (PLAIN.test(f.name)) s -= 4;                                // the everyday version
    if (COMMON.test(f.name)) s -= 3;
    // USDA's generic "not further specified" version of a food ("Fish, salmon, NFS"), not of a dish ("Egg foo yung, NFS")
    if (/,\s*NFS(,|$)/.test(f.name)) s -= head.length === 1 ? 12 : 2;
    scored.push({ f, s });
  }
  return scored.sort((a, b) => a.s - b.s || a.f.name.length - b.f.name.length || a.f.name.localeCompare(b.f.name)).slice(0, max).map(x => x.f);
}

// ---------- USDA FoodData Central → compact file ----------
// The file in public/: { v: 1, source, foods: [[name, kcal100, portionLabel | null, grams | null], …] }
export type UsdaFile = { v: 1; source: string; foods: [string, number, string | null, number | null][] };
// Energy (kcal): FDC id 1008 (FNDDS files use its nutrient number, 208); Atwater general / specific (Foundation foods)
export const USDA_ENERGY_IDS = ['1008', '208', '2047', '2048'];
const MAIN_ENERGY = new Set(['1008', '208']);
export const isMainEnergy = (id: string) => MAIN_ENERGY.has(id);
/** Foods for babies are Bebig's business, not hers. */
export const notForHer = (name: string) => /^(baby food|infant formula|milk, human)\b/i.test(name);

/** The typical portion for a food from FDC's food_portion rows (FNDDS: "Quantity not specified" where there is one). */
export function pickPortion(rows: { seq_num?: string; amount?: string; portion_description?: string; modifier?: string; unit?: string; gram_weight?: string }[]): { label: string; grams: number } | null {
  const ok = rows.filter(r => Number(r.gram_weight) > 0);
  if (!ok.length) return null;
  const typical = ok.find(r => /quantity not specified/i.test(r.portion_description ?? ''));
  const r = typical ?? [...ok].sort((a, b) => Number(a.seq_num ?? 99) - Number(b.seq_num ?? 99))[0];
  const grams = Math.round(Number(r.gram_weight));
  if (typical) return { label: 'a typical portion', grams };
  const unit = r.unit && !/undetermined/i.test(r.unit) ? r.unit : '';
  const desc = (r.portion_description || [r.amount && Number(r.amount) !== 0 ? trimNum(r.amount) : '', unit, r.modifier ?? ''].filter(Boolean).join(' ')).replace(/\s+/g, ' ').trim();
  return { label: desc || `${grams} g`, grams };
}
const trimNum = (s: string) => String(Number(s));

/** Friendlier names: "Bananas, raw" → "Banana, raw"; long FNDDS names are kept (they carry the detail). */
export function tidyName(s: string): string {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export function toUsdaFile(foods: { name: string; kcal100: number; portion: { label: string; grams: number } | null }[], source: string): UsdaFile {
  const seen = new Set<string>(); const out: UsdaFile['foods'] = [];
  for (const f of [...foods].sort((a, b) => a.name.localeCompare(b.name))) {
    const k = norm(f.name); if (seen.has(k) || !(f.kcal100 >= 0) || f.kcal100 > 1000) continue; seen.add(k);
    out.push([f.name.slice(0, 120), Math.round(f.kcal100), f.portion?.label.slice(0, 60) ?? null, f.portion?.grams ?? null]);
  }
  return { v: 1, source, foods: out };
}
export const fromUsdaFile = (file: UsdaFile): DbFood[] =>
  file.foods.map(([name, kcal100, label, grams]) => ({ name, kcal100, portion: label && grams ? { label, grams } : null, from: 'usda' as const }));

// ---------- loading the built-in file (once, on first use; the service worker keeps it for offline use) ----------
let loaded: Promise<DbFood[]> | null = null;
export function builtInFoods(): Promise<DbFood[]> {
  return loaded ??= fetch('/foods-usda.json').then(r => (r.ok ? r.json() : null)).then((f: UsdaFile | null) => (f?.v === 1 ? fromUsdaFile(f) : []))
    .catch(() => { loaded = null; return []; });
}
