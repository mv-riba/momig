// Favourites (one tap) and "Again today?" (yesterday's food, closest to this time of day).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { memoryPersist } from '../src/lib/idb.ts';
import { repeatFoods } from '../src/lib/calc.ts';
import type { FoodEntry } from '../src/lib/types.ts';

const store = await import('../src/lib/store.ts');
await store.initStore(memoryPersist());
store.setRemoteAuth({
  async register(email: string, _pw: string, display_name: string) { return { user_id: 'u1', email, display_name }; },
  async signIn(email: string) { return { user_id: 'u1', email, display_name: '' }; },
  async reset() {}, async resetWithCode(email: string) { return { user_id: 'u1', email, display_name: '' }; },
  async confirmSignup(email: string) { return { user_id: 'u1', email, display_name: '' }; }, async resendSignup() {},
  async signOut() {}, async deleteAccount() {}, onSignedIn() {},
});
await store.register('fav@x.fi', 'Password1!', '');

test('favourites: newest first, one per name (any case), synced with settings', () => {
  assert.ok(store.saveFavourite({ name: 'Porridge', kcal: 250, portion: 'medium' }));
  assert.ok(store.saveFavourite({ name: 'Toast', kcal: 150 }));
  assert.ok(store.saveFavourite({ name: 'porridge ', kcal: 260 }));
  assert.deepEqual(store.favourites().map(f => [f.name, f.kcal]), [['porridge', 260], ['Toast', 150]]);
  assert.ok(store.isFavourite('PORRIDGE'));
  const op = store.getState().outbox.filter(o => o.table === 'settings').pop()!;
  assert.equal(op.row.favourite_foods.length, 2, 'goes to the server with her settings');
  store.removeFavourite('Toast');
  assert.deepEqual(store.favourites().map(f => f.name), ['porridge']);
});

test('at most 30 favourites; updating one that’s there still works when full', () => {
  for (let i = 0; i < 29; i++) assert.ok(store.saveFavourite({ name: `Food ${i}`, kcal: i }));
  assert.equal(store.favourites().length, 30);
  assert.equal(store.saveFavourite({ name: 'One more', kcal: 1 }), false);
  assert.equal(store.saveFavourite({ name: 'Food 3', kcal: 99 }), true);
  assert.equal(store.favourites()[0].kcal, 99);
});

const tz = 'Europe/Helsinki';
const e = (name: string, at: string, kcal: number | null = 100): FoodEntry => ({ food_id: name + at, created_by: 'u1', at, name, kcal, source: 'manual', created_at: at, updated_at: at });
test('“Again today?”: yesterday’s foods not yet had today, closest to now first', () => {
  const now = Date.parse('2026-12-03T06:00:00Z'); // 08:00 in Helsinki
  const food = [
    e('Porridge', '2026-12-02T06:10:00Z'), e('Coffee', '2026-12-02T06:30:00Z'), e('Soup', '2026-12-02T10:00:00Z'), e('Pasta', '2026-12-02T16:00:00Z'),
    e('porridge', '2026-12-02T07:00:00Z'),   // same name twice yesterday: once
    e('Coffee', '2026-12-03T05:30:00Z'),     // already had today
    e('Cake', '2026-12-01T06:00:00Z'),       // two days ago
  ];
  assert.deepEqual(repeatFoods(food, tz, now).map(f => f.name), ['Porridge', 'Soup', 'Pasta']);
  assert.deepEqual(repeatFoods([], tz, now), []);
});
