// The Week tab's history: weeks Monday to Sunday, month grids, calendar dots, and adding to an earlier day.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { week, mondayOf, weekLabel, monthGrid, dayMarks, firstLoggedDay, atOnDay, smallWins } from '../src/lib/calc.ts';
import type { FoodEntry, WaterEntry, MoveEntry } from '../src/lib/types.ts';

const TZ = 'Europe/Helsinki';
const base = { created_by: 'u', created_at: '', updated_at: '' };
const food = (at: string): FoodEntry => ({ ...base, food_id: at, at, name: 'x', kcal: 100, source: 'manual' });
const water = (at: string): WaterEntry => ({ ...base, water_id: at, at, ml: 250 });
const move = (at: string): MoveEntry => ({ ...base, move_id: at, at, kind: 'walk', minutes: 20 });

test('weeks run Monday to Sunday; days after today are marked as future', () => {
  assert.equal(mondayOf('2026-12-03'), '2026-11-30'); // a Thursday
  assert.equal(mondayOf('2026-11-30'), '2026-11-30');
  assert.equal(mondayOf('2026-12-06'), '2026-11-30'); // Sunday
  const w = week({ food: [], water: [], move: [] }, TZ, '2026-12-06', '2026-12-03');
  assert.deepEqual(w.map(d => d.label), ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']);
  assert.deepEqual(w.map(d => d.today), [false, false, false, true, false, false, false]);
  assert.deepEqual(w.map(d => d.future), [false, false, false, false, true, true, true]);
});

test('week labels: the year only when it isn’t this year, or the week spans two', () => {
  assert.equal(weekLabel('2026-11-30', 2026), '30 Nov – 6 Dec');
  assert.equal(weekLabel('2026-12-07', 2026), '7–13 Dec');
  assert.equal(weekLabel('2026-12-28', 2026), '28 Dec 2026 – 3 Jan 2027');
  assert.equal(weekLabel('2026-12-07', 2027), '7–13 Dec 2026');
});

test('month grid: Monday first, blanks before the 1st and after the last day', () => {
  const dec = monthGrid(2026, 12); // 1 Dec 2026 is a Tuesday
  assert.deepEqual(dec[0], [null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
  assert.equal(dec.length, 5); assert.deepEqual(dec[4], ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', null, null, null]);
  assert.equal(monthGrid(2027, 2).flat().filter(Boolean).length, 28);
  assert.equal(monthGrid(2028, 2).flat().filter(Boolean).length, 29);
});

test('calendar dots: only for trackers that are on, by her local day', () => {
  const all = { food: [food('2026-12-01T22:30:00Z')], water: [water('2026-12-02T08:00:00Z')], move: [move('2026-12-02T09:00:00Z')] };
  const m = dayMarks(all, TZ, { track_food: true, track_water: true, track_move: false });
  assert.deepEqual([...m.get('2026-12-02')!].sort(), ['food', 'water'], '22:30 UTC on 1 Dec is 00:30 on 2 Dec in Helsinki');
  assert.equal(m.get('2026-12-01'), undefined);
  assert.equal(firstLoggedDay(all, TZ), '2026-12-02');
  assert.equal(firstLoggedDay({ food: [], water: [], move: [] }, TZ), null);
});

test('adding to an earlier day: that day at the time it is now, never in the future', () => {
  const now = Date.parse('2026-12-03T13:25:00Z'); // 15:25 in Helsinki
  assert.equal(atOnDay('2026-11-28', TZ, now), '2026-11-28T13:25:00.000Z');
  assert.equal(atOnDay('2026-12-03', TZ, now), new Date(now).toISOString());
  assert.equal(atOnDay('2026-12-04', TZ, now), new Date(now).toISOString());
});

test('small wins for an earlier week say “that week”', () => {
  const days = week({ food: [], water: [], move: [move('2026-11-24T10:00:00Z')] }, TZ, '2026-11-29', '2026-12-03');
  assert.deepEqual(smallWins(days, { track_food: false, track_water: false, track_move: true, water_goal: 8 }, 'that week'), ['You got outside on 1 day that week.']);
});
