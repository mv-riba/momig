// Walks from Bebig: free during early access, then Bebig Plus or the bundle. Momig Plus alone doesn't unlock it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { access, combineBebigPlus, lastIncludedDay, type MomigPlusStatus, type BebigPlusStatus } from '../src/lib/plans.ts';

const EA = '2026-12-31T22:00:00Z'; // 1 Jan 2027 00:00 Helsinki
const before = Date.parse('2026-12-31T21:59:00Z'), after = Date.parse('2027-01-01T08:00:00Z');
const momig = (p: Partial<MomigPlusStatus> = {}): MomigPlusStatus => ({ plus: false, early_access: false, early_access_until: EA, plan: null, source: null, status: null, expires_at: null, checked_at: '', ...p });
const bebig = (p: Partial<BebigPlusStatus> = {}): BebigPlusStatus => ({ early_access_until: EA, paid: false, expires_at: null, checked_at: '', ...p });

test('free for everyone until 1 January (Helsinki), from the build’s date when nothing is cached', () => {
  assert.deepEqual(access('bebig_walks', before, null, null, EA), { allowed: true, by: 'early_access', early_access_until: EA });
  assert.equal(access('bebig_walks', after, null, null, EA).allowed, false);
});

test('the server’s early-access date wins over the build’s', () => {
  const later = '2027-02-01T00:00:00Z';
  assert.equal(access('bebig_walks', after, momig({ early_access_until: later }), null, EA).by, 'early_access');
});

test('after early access: the bundle or Bebig Plus unlocks it, Momig Plus alone does not', () => {
  assert.equal(access('bebig_walks', after, momig({ plan: 'bundle', source: 'play', status: 'active' }), null, EA).by, 'bundle');
  assert.equal(access('bebig_walks', after, momig({ plan: 'plus', source: 'play', status: 'active' }), null, EA).allowed, false);
  assert.equal(access('bebig_walks', after, momig(), bebig({ paid: true }), EA).by, 'bebig_plus');
  assert.equal(access('bebig_walks', after, momig(), bebig({ paid: false }), EA).allowed, false);
});

test('an ended plan locks again, even offline with an old cached status', () => {
  const ended = '2027-01-01T06:00:00Z';
  assert.equal(access('bebig_walks', after, momig({ plan: 'bundle', source: 'trial', status: 'active', expires_at: ended }), null, EA).allowed, false);
  assert.equal(access('bebig_walks', after, momig(), bebig({ paid: true, expires_at: ended }), EA).allowed, false);
  assert.equal(access('bebig_walks', after, momig({ plan: 'bundle', source: 'play', status: 'refunded' }), null, EA).allowed, false);
});

test('Bebig’s early access is not a paid plan: it ends on 1 January too', () => {
  // Bebig answers plus: true during its early access, but with no source
  const st = combineBebigPlus([{ plus: true, early_access: true, early_access_until: EA, source: null, expires_at: null }], before)!;
  assert.equal(st.paid, false);
  assert.equal(access('bebig_walks', after, null, st, '').allowed, false);
});

test('Bebig Plus in any of her families counts; the longest-lasting plan is kept', () => {
  const st = combineBebigPlus([
    null,
    { source: null, early_access_until: EA },
    { source: 'trial', status: 'active', expires_at: '2027-01-10T00:00:00Z', early_access_until: EA },
    { source: 'play', status: 'active', expires_at: '2027-03-01T00:00:00Z', early_access_until: EA },
  ], after)!;
  assert.equal(st.paid, true); assert.equal(st.expires_at, '2027-03-01T00:00:00Z');
  assert.equal(combineBebigPlus([], after), null);
});

test('“until 31 December” for an end of 1 January 00:00', () => {
  assert.equal(lastIncludedDay(EA, 'Europe/Helsinki'), '31 December');
});
