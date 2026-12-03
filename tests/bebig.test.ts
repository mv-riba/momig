// Walks from Bebig: one way, never twice, only her own, and her choices in Momig stick.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planImport, walkMinutes, looksLikeWalk, type BebigWalk } from '../src/lib/bebig.ts';
import type { MoveEntry } from '../src/lib/types.ts';

const U = 'momig-u', B = 'bebig-u', T = 'tracker-walk';
const w = (id: string, p: Partial<BebigWalk> = {}): BebigWalk => ({ extra_id: id, tracker_id: T, datetime: '2026-12-02T10:00:00+00:00', duration_seconds: 1800, created_by: B, deleted_at: null, server_updated_at: '2026-12-02T10:31:00+00:00', ...p });
const m = (id: string, p: Partial<MoveEntry> = {}): MoveEntry => ({ move_id: id, created_by: U, at: '2026-12-02T10:00:00.000Z', kind: 'pram_walk', minutes: 30, created_at: '', updated_at: '', deleted_at: null, source: 'bebig', ...p });
const plan = (walks: BebigWalk[], local: Record<string, MoveEntry> = {}, trackers = [T]) => planImport(walks, local, U, B, trackers, Date.parse('2026-12-03T12:00:00Z'));

test('a new Bebig walk is added, keeping the Bebig id so it can never be saved twice', () => {
  assert.deepEqual(plan([w('e1')]), [{ op: 'add', id: 'e1', at: '2026-12-02T10:00:00.000Z', minutes: 30 }]);
  assert.deepEqual(plan([w('e1')], { e1: m('e1') }), [], 'already here and unchanged: nothing to do');
});

test('only walks she logged herself, and only from the trackers she picked', () => {
  assert.deepEqual(plan([w('e1', { created_by: 'partner' })]), []);
  assert.deepEqual(plan([w('e1', { tracker_id: 'tummy-time' })]), []);
  assert.deepEqual(plan([w('e1')], {}, []), []);
});

test('changed in Bebig → changed here; deleted in Bebig → removed here', () => {
  assert.deepEqual(plan([w('e1', { duration_seconds: 2700 })], { e1: m('e1') }), [{ op: 'update', id: 'e1', at: '2026-12-02T10:00:00.000Z', minutes: 45 }]);
  assert.deepEqual(plan([w('e1', { deleted_at: '2026-12-02T11:00:00Z' })], { e1: m('e1') }), [{ op: 'remove', id: 'e1' }]);
  assert.deepEqual(plan([w('e1', { deleted_at: '2026-12-02T11:00:00Z' })]), [], 'deleted before it ever came across');
});

test('removed in Momig stays removed', () => {
  assert.deepEqual(plan([w('e1', { duration_seconds: 2700 })], { e1: m('e1', { deleted_at: '2026-12-02T12:00:00Z' }) }), []);
});

test('a walk she already logged by hand in Momig (within 15 minutes) isn’t added again', () => {
  const hand = { h1: m('h1', { source: null, kind: 'walk', at: '2026-12-02T10:10:00.000Z' }) };
  assert.deepEqual(plan([w('e1')], hand), []);
  const later = { h1: m('h1', { source: null, kind: 'walk', at: '2026-12-02T10:20:00.000Z' }) };
  assert.equal(plan([w('e1')], later).length, 1, '20 minutes apart: two walks');
  const yoga = { h1: m('h1', { source: null, kind: 'yoga', at: '2026-12-02T10:00:00.000Z' }) };
  assert.equal(plan([w('e1')], yoga).length, 1, 'other movement doesn’t count');
});

test('another Momig account on the same phone is never touched', () => {
  assert.deepEqual(plan([w('e1', { duration_seconds: 2700 })], { e1: m('e1', { created_by: 'someone-else' }) }), []);
});

test('the newest copy wins when a page holds an entry twice', () => {
  const a = plan([w('e1', { duration_seconds: 600, server_updated_at: '2026-12-02T10:40:00Z' }), w('e1', { duration_seconds: 1200, server_updated_at: '2026-12-02T10:50:00Z' })]);
  assert.deepEqual(a, [{ op: 'add', id: 'e1', at: '2026-12-02T10:00:00.000Z', minutes: 20 }]);
});

test('minutes: rounded, at least 1, at most 600; a mis-tap under 30 s doesn’t count', () => {
  assert.equal(walkMinutes(29), null); assert.equal(walkMinutes(null), null);
  assert.equal(walkMinutes(30), 1); assert.equal(walkMinutes(89), 1); assert.equal(walkMinutes(90), 2);
  assert.equal(walkMinutes(86400), 600);
  assert.deepEqual(plan([w('e1', { duration_seconds: 10 })]), []);
  assert.deepEqual(plan([w('e1', { duration_seconds: 10 })], { e1: m('e1') }), [{ op: 'remove', id: 'e1' }], 'shortened to a mis-tap in Bebig');
});

test('trackers that sound like walks are picked for her', () => {
  for (const n of ['Walk', 'Pram walk', 'Stroll', 'Buggy', 'pushchair', 'Kävely', 'Vaunulenkki']) assert.ok(looksLikeWalk(n), n);
  for (const n of ['Tummy time', 'Pumping', 'Bath']) assert.ok(!looksLikeWalk(n), n);
});
