// Gentle exercises: the pace is hers. Level 1 to start, "too much" steps down quietly, nothing steps up on its own,
// and a level up is only ever offered when she switched that on and said the last one felt easy.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { currentLevel, dailyPick, offerUp } from '../src/lib/gentle.ts';
import { ROUTINES, FAMILIES, routineById } from '../src/lib/routines.ts';
import { timeline, week, smallWins } from '../src/lib/calc.ts';
import type { MoveEntry, Feel, Level } from '../src/lib/types.ts';

const base = { created_by: 'u', created_at: '', updated_at: '', deleted_at: null };
const done = (id: string, at: string, routine_id: string, level: Level, feel: Feel | null = null): MoveEntry =>
  ({ ...base, move_id: id, at, kind: 'gentle', minutes: 5, routine_id, level, feel });
const walk = (id: string, at: string): MoveEntry => ({ ...base, move_id: id, at, kind: 'walk', minutes: 20 });

test('the library: unique slug ids, every family has a very gentle routine, sensible lengths', () => {
  const ids = ROUTINES.map(r => r.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) assert.match(id, /^[a-z0-9-]{1,40}$/); // same rule as the database
  for (const f of FAMILIES) assert.ok(ROUTINES.some(r => r.family === f.id && r.level === 1), f.id);
  for (const r of ROUTINES) { assert.ok(r.minutes >= 1 && r.minutes <= 600); assert.ok(r.steps.length >= 2); }
});

test('the wording stays gentle: no weight, calories or "bounce back"', () => {
  const text = ROUTINES.flatMap(r => [r.title, r.about, r.note ?? '', ...r.steps]).join(' ').toLowerCase();
  for (const w of ['bounce back', 'calorie', 'kcal', 'weight', 'burn', 'flat tummy', 'get your body back', 'lose']) assert.ok(!text.includes(w), w);
});

test('everyone starts at level 1', () => {
  assert.equal(currentLevel([]), 1);
  assert.equal(currentLevel([walk('w', '2026-11-28T10:00:00Z')]), 1);
  assert.equal(dailyPick('2026-11-29', 1).level, 1);
});

test('the level is the one she last chose; "too much" steps down one, never below 1', () => {
  assert.equal(currentLevel([done('a', '2026-11-27T10:00:00Z', 'walk-1', 1), done('b', '2026-11-28T10:00:00Z', 'walk-2', 2)]), 2);
  assert.equal(currentLevel([done('b', '2026-11-28T10:00:00Z', 'walk-2', 2, 'too_much')]), 1);
  assert.equal(currentLevel([done('a', '2026-11-28T10:00:00Z', 'core-1', 1, 'too_much')]), 1);
});

test('"could do a bit more" never moves her up by itself', () => {
  assert.equal(currentLevel([done('a', '2026-11-28T10:00:00Z', 'core-1', 1, 'more')]), 1);
});

test('the daily pick is stable for a day, and "Another one" cycles through that level', () => {
  assert.equal(dailyPick('2026-11-29', 1).id, dailyPick('2026-11-29', 1).id);
  const level1 = ROUTINES.filter(r => r.level === 1);
  const seen = new Set(level1.map((_, i) => dailyPick('2026-11-29', 1, i).id));
  assert.equal(seen.size, level1.length);
});

test('a level up is only offered with offer_more on and her last answer "could do a bit more"', () => {
  const easy = [done('a', '2026-11-28T10:00:00Z', 'core-1', 1, 'more')];
  assert.equal(offerUp(easy, false, '2026-11-29'), null);
  assert.equal(offerUp(easy, undefined, '2026-11-29'), null);
  assert.equal(offerUp([done('a', '2026-11-28T10:00:00Z', 'core-1', 1, 'just_right')], true, '2026-11-29'), null);
  const up = offerUp(easy, true, '2026-11-29');
  assert.equal(up?.level, 2);
  assert.equal(up?.family, 'core'); // the same kind of routine, one step up
  assert.equal(offerUp([done('a', '2026-11-28T10:00:00Z', 'walk-3', 3, 'more')], true, '2026-11-29'), null); // nothing above 3
  // only her latest answer counts
  assert.equal(offerUp([...easy, done('b', '2026-11-28T18:00:00Z', 'neck-1', 1, 'too_much')], true, '2026-11-29'), null);
});

test('a finished routine shows by name in the timeline and counts in the week', () => {
  const m = done('a', '2026-11-29T08:00:00Z', 'core-1', 1);
  const items = timeline({ food: [], water: [], move: [m] }, { track_food: false, track_water: false, track_move: true, hide_numbers: false });
  assert.equal(items[0].title, routineById('core-1')!.title);
  assert.match(items[0].sub, /Gentle exercise/);
  const days = week({ food: [], water: [], move: [m] }, 'Europe/Helsinki', '2026-11-29');
  assert.equal(days[6].gentle, 1);
  const wins = smallWins(days, { track_food: false, track_water: false, track_move: true, water_goal: 8 });
  assert.ok(wins.includes('You took a gentle moment on 1 day.'));
});
