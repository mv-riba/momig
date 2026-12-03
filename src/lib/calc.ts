// Pure, deterministic calculations for Today and Week (unit-tested). No judgement lives here: just sums,
// and the conditions for the few gentle notes she can switch off.
import type { FoodEntry, WaterEntry, MoveEntry, Settings } from './types';
import { moveLabel } from './types';
import { routineById } from './routines';
import { dateKey, addDays, todayKey, zonedParts, weekdayIndex, parseKey, monthName, pad, daysInMonth, zonedToUtc } from './time';

export interface DayData { food: FoodEntry[]; water: WaterEntry[]; move: MoveEntry[] }
export const inDay = <T extends { at: string }>(rows: T[], key: string, tz: string) => rows.filter(r => dateKey(r.at, tz) === key);
export function dayData(all: DayData, key: string, tz: string): DayData {
  return { food: inDay(all.food, key, tz), water: inDay(all.water, key, tz), move: inDay(all.move, key, tz) };
}
export const kcalOf = (food: FoodEntry[]) => food.reduce((a, f) => a + (f.kcal ?? 0), 0);
export const minutesOf = (move: MoveEntry[]) => move.reduce((a, m) => a + m.minutes, 0);
export const glassesOf = (water: WaterEntry[]) => water.length;
export const litresOf = (water: WaterEntry[]) => water.reduce((a, w) => a + w.ml, 0) / 1000;

export type FoodNote = { kind: 'under' | 'over' | 'ok'; text: string } | null;
/** A gentle note about food, only when she set her own goal, kept notes on and doesn't hide numbers.
 *  "Under" only shows from 18:00 (earlier, a low total just means the day isn't over). Never red, never a number to chase. */
export function foodNote(s: Pick<Settings, 'kcal_goal' | 'gentle_notes' | 'hide_numbers'>, kcal: number, hour: number): FoodNote {
  const goal = s.kcal_goal;
  if (!goal || !s.gentle_notes || s.hide_numbers) return null;
  if (kcal > goal * 1.15) return { kind: 'over', text: 'You’re past the goal you set for today. One day doesn’t define anything. This is just so you know.' };
  if (hour >= 18 && kcal < goal * 0.6) return { kind: 'under', text: 'Busy days make it easy to forget to eat. Maybe a snack and a drink?' };
  if (kcal >= goal * 0.9) return { kind: 'ok', text: 'Right around your goal today.' };
  return null;
}

export interface TimelineItem { kind: 'food' | 'water' | 'move'; id: string; at: string; title: string; sub: string }
/** Newest first. With hide_numbers, food shows no calories. */
export function timeline(d: DayData, s: Pick<Settings, 'track_food' | 'track_water' | 'track_move' | 'hide_numbers'>): TimelineItem[] {
  const items: TimelineItem[] = [];
  if (s.track_food) for (const f of d.food) items.push({ kind: 'food', id: f.food_id, at: f.at, title: f.name, sub: s.hide_numbers ? 'Food' : f.kcal != null ? `${f.kcal} kcal` : 'Food' });
  if (s.track_water) for (const w of d.water) items.push({ kind: 'water', id: w.water_id, at: w.at, title: 'Glass of water', sub: `${w.ml} ml` });
  if (s.track_move) for (const m of d.move) items.push({ kind: 'move', id: m.move_id, at: m.at, title: routineById(m.routine_id)?.title ?? moveLabel(m.kind), sub: m.routine_id ? `Gentle exercise · ${m.minutes} min` : m.source === 'bebig' ? `${m.minutes} min · from Bebig` : `${m.minutes} min` });
  return items.sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id));
}

/** Her recent foods (last 30 days), newest first, one per name, with the calories she gave last time. */
export function recentFoods(food: FoodEntry[], now = Date.now(), max = 6): { name: string; kcal: number | null }[] {
  const seen = new Set<string>(); const out: { name: string; kcal: number | null }[] = [];
  for (const f of [...food].sort((a, b) => b.at.localeCompare(a.at))) {
    if (now - Date.parse(f.at) > 30 * 86400000) break;
    const k = f.name.trim().toLowerCase(); if (seen.has(k)) continue;
    seen.add(k); out.push({ name: f.name.trim(), kcal: f.kcal }); if (out.length >= max) break;
  }
  return out;
}

/** "Again today?": what she had yesterday and hasn't had today, one per name, closest to this time of day first. */
export function repeatFoods(food: FoodEntry[], tz: string, now = Date.now(), max = 6): { name: string; kcal: number | null; portion: FoodEntry['portion'] }[] {
  const today = dateKey(new Date(now), tz); const yesterday = addDays(today, -1);
  const had = new Set(food.filter(f => dateKey(f.at, tz) === today).map(f => f.name.trim().toLowerCase()));
  const mins = (d: Date) => { const p = zonedParts(d, tz); return p.h * 60 + p.mi; };
  const nowMin = mins(new Date(now));
  const seen = new Set<string>(); const out: { name: string; kcal: number | null; portion: FoodEntry['portion']; d: number }[] = [];
  for (const f of food.filter(f => dateKey(f.at, tz) === yesterday)) {
    const k = f.name.trim().toLowerCase(); if (had.has(k) || seen.has(k)) continue; seen.add(k);
    const d = Math.abs(mins(new Date(f.at)) - nowMin);
    out.push({ name: f.name.trim(), kcal: f.kcal, portion: f.portion ?? null, d: Math.min(d, 1440 - d) });
  }
  return out.sort((a, b) => a.d - b.d).slice(0, max).map(({ d: _d, ...r }) => r);
}

export interface WeekDay { key: string; label: string; today: boolean; future: boolean; kcal: number; foods: number; glasses: number; minutes: number; outside: boolean; gentle: number }
const WD = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
/** Seven days, oldest first, ending on `end` (today by default). `today` marks today; later days are `future`. */
export function week(all: DayData, tz: string, end = todayKey(tz), today = end): WeekDay[] {
  const days: WeekDay[] = [];
  for (let i = 6; i >= 0; i--) {
    const key = addDays(end, -i); const d = dayData(all, key, tz);
    days.push({ key, label: WD[weekdayIndex(key)], today: key === today, future: key > today, kcal: kcalOf(d.food), foods: d.food.length, glasses: glassesOf(d.water), minutes: minutesOf(d.move),
      outside: d.move.some(m => m.kind === 'walk' || m.kind === 'pram_walk'), gentle: d.move.filter(m => m.kind === 'gentle').length });
  }
  return days;
}

/** Small wins: only good news, only counted days (no streaks, nothing to lose). */
export function smallWins(days: WeekDay[], s: Pick<Settings, 'track_food' | 'track_water' | 'track_move' | 'water_goal'>, when = 'this week'): string[] {
  const wins: string[] = []; const n = (k: number) => `${k} day${k === 1 ? '' : 's'}`;
  if (s.track_move) { const out = days.filter(d => d.outside).length; if (out) wins.push(`You got outside on ${n(out)} ${when}.`); else { const m = days.filter(d => d.minutes).length; if (m) wins.push(`You moved on ${n(m)} ${when}.`); }
    const g = days.filter(d => d.gentle).length; if (g) wins.push(`You took a gentle moment on ${n(g)}.`); }
  if (s.track_water) { const g = days.filter(d => d.glasses >= s.water_goal).length; if (g) wins.push(`You reached your water goal on ${n(g)}.`); }
  if (s.track_food) { const f = days.filter(d => d.foods).length; if (f >= 3) wins.push(`You found time to log meals on ${n(f)}.`); }
  return wins;
}

// ---------- history: weeks, months, days ----------
/** Monday of the week that holds `key`. */
export const mondayOf = (key: string) => addDays(key, -weekdayIndex(key));
/** "1–7 Dec", "29 Dec – 4 Jan 2027" (the year only when it isn't this year or the week spans two). */
export function weekLabel(monday: string, thisYear: number): string {
  const sun = addDays(monday, 6); const a = parseKey(monday), b = parseKey(sun);
  const mon3 = (m: number) => monthName(m).slice(0, 3);
  const yr = a.y !== b.y || b.y !== thisYear ? ` ${b.y}` : '';
  if (a.m === b.m) return `${a.d}–${b.d} ${mon3(b.m)}${yr}`;
  return `${a.d} ${mon3(a.m)}${a.y !== b.y ? ` ${a.y}` : ''} – ${b.d} ${mon3(b.m)}${yr}`;
}
/** A month as calendar rows, Monday first: day keys, with null for the blanks before the 1st and after the last day. */
export function monthGrid(y: number, m: number): (string | null)[][] {
  const first = `${y}-${pad(m)}-01`; const n = daysInMonth(y, m);
  const cells: (string | null)[] = [...Array(weekdayIndex(first)).fill(null), ...Array.from({ length: n }, (_, i) => `${y}-${pad(m)}-${pad(i + 1)}`)];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, r) => cells.slice(r * 7, r * 7 + 7));
}
/** Which of her switched-on trackers have something logged on each day (for the calendar dots). */
export function dayMarks(all: DayData, tz: string, s: Pick<Settings, 'track_food' | 'track_water' | 'track_move'>): Map<string, Set<'food' | 'water' | 'move'>> {
  const out = new Map<string, Set<'food' | 'water' | 'move'>>();
  const mark = (at: string, k: 'food' | 'water' | 'move') => { const key = dateKey(at, tz); (out.get(key) ?? out.set(key, new Set()).get(key)!).add(k); };
  if (s.track_food) for (const f of all.food) mark(f.at, 'food');
  if (s.track_water) for (const w of all.water) mark(w.at, 'water');
  if (s.track_move) for (const m of all.move) mark(m.at, 'move');
  return out;
}
/** The first day with anything logged (how far back the history goes), or null. */
export function firstLoggedDay(all: DayData, tz: string): string | null {
  let min: string | null = null;
  for (const r of [...all.food, ...all.water, ...all.move]) if (!min || r.at < min) min = r.at;
  return min ? dateKey(min, tz) : null;
}
/** A new entry on an earlier day: that day at the time it is now (never later than now). */
export function atOnDay(key: string, tz: string, now = Date.now()): string {
  const p = zonedParts(new Date(now), tz); const { y, m, d } = parseKey(key);
  const t = zonedToUtc(y, m, d, p.h, p.mi, tz).getTime();
  return new Date(Math.min(t, now)).toISOString();
}

export const hourIn = (tz: string, at = new Date()) => zonedParts(at, tz).h;
