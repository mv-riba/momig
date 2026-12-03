// Walks from Bebig: one way, Bebig → Momig. Nothing is ever written to Bebig.
//
// How it works
//  • In Settings → Movement → Walks from Bebig she signs in to her Bebig account (Bebig's own sign-in, with Bebig's
//    security check). The Bebig session stays on this phone only and is wiped when she signs out of Momig.
//  • Momig reads, with her own Bebig session (so Bebig's row-level security applies), the entries of the Bebig
//    "How long" trackers she picks (a tracker called "walk", "pram" or "stroll" is picked for her). Only entries
//    she logged herself are read (created_by = her Bebig account), never a partner's or caregiver's.
//  • Each one becomes a Momig movement entry of kind "pram_walk", source "bebig", whose move_id is the Bebig
//    entry's id: the same walk can't be saved twice, whichever of her phones brings it in, and Momig's own sync
//    carries it to her other phones (so only one phone needs to be connected).
//  • A walk she already logged by hand in Momig (a walk or pram walk starting within 15 minutes) isn't added again.
//  • Changed in Bebig → changed here. Deleted in Bebig → removed here. Removed here → stays removed.
//  • Imports are paged by (server_updated_at, extra_id), like Momig's own sync, and the cursor only moves after a
//    page has been applied.
//  • Needs Bebig Plus or the Bebig + Momig bundle (free during early access): lib/plans.ts. Walks already brought
//    in always stay.
import { config, type BebigConfig } from './config';
import { afterFilter, plusStatus as momigPlusStatus } from './supabase';
import { syncMode } from './sync';
import {
  getState, currentUserId, myBebigLink, setBebigLink, patchBebigLink, setMomigPlus, addEntry, updateEntry, deleteEntry, type BebigLink,
} from './store';
import { access, combineBebigPlus, type Access } from './plans';
import type { MoveEntry } from './types';

export const DEDUPE_MINUTES = 15;
const PAGE = 500;

// ---------- planning (pure, unit-tested) ----------

export interface BebigWalk {
  extra_id: string; tracker_id: string; datetime: string; duration_seconds: number | null;
  created_by: string; deleted_at: string | null; server_updated_at: string;
}
export type ImportAction =
  | { op: 'add'; id: string; at: string; minutes: number }
  | { op: 'update'; id: string; at: string; minutes: number }
  | { op: 'remove'; id: string };

/** Minutes for Momig (1–600), or null for a walk too short to count (under 30 s: a mis-tap). */
export function walkMinutes(seconds: number | null | undefined): number | null {
  if (!seconds || seconds < 30) return null;
  return Math.min(600, Math.max(1, Math.round(seconds / 60)));
}

/**
 * What to do with a page of Bebig entries. `local` is Momig's move entries on this phone (any account);
 * only `uid`'s rows are considered. Entries not logged by `bebigUid` are ignored.
 */
export function planImport(walks: BebigWalk[], local: Record<string, MoveEntry>, uid: string, bebigUid: string, trackerIds: string[], now = Date.now()): ImportAction[] {
  const trackers = new Set(trackerIds);
  const mine = Object.values(local).filter(m => m.created_by === uid);
  const manual = mine.filter(m => !m.deleted_at && m.source !== 'bebig' && (m.kind === 'walk' || m.kind === 'pram_walk')).map(m => Date.parse(m.at));
  // the newest copy of each entry wins if a page holds it twice
  const latest = new Map<string, BebigWalk>();
  for (const w of walks) {
    const prev = latest.get(w.extra_id);
    if (!prev || w.server_updated_at >= prev.server_updated_at) latest.set(w.extra_id, w);
  }
  const out: ImportAction[] = [];
  for (const w of latest.values()) {
    if (w.created_by !== bebigUid || !trackers.has(w.tracker_id)) continue;
    const cur = local[w.extra_id];
    if (cur && cur.created_by !== uid) continue;       // another account on this phone: never touch
    if (cur && cur.source !== 'bebig') continue;        // not ours (can't happen with UUIDs, but never overwrite)
    const minutes = walkMinutes(w.duration_seconds);
    const at = new Date(Date.parse(w.datetime)).toISOString();
    const gone = !!w.deleted_at || minutes == null || Date.parse(at) > now + 86400000;
    if (!cur) {
      if (gone) continue;
      if (manual.some(t => Math.abs(t - Date.parse(at)) <= DEDUPE_MINUTES * 60000)) continue; // she logged it here already
      out.push({ op: 'add', id: w.extra_id, at, minutes: minutes! });
    } else if (cur.deleted_at) {
      continue;                                          // she removed it in Momig: it stays removed
    } else if (gone) {
      out.push({ op: 'remove', id: w.extra_id });
    } else if (cur.minutes !== minutes || Date.parse(cur.at) !== Date.parse(at)) {
      out.push({ op: 'update', id: w.extra_id, at, minutes: minutes! });
    }
  }
  return out;
}

/** Trackers picked for her when she connects: Bebig "How long" trackers that sound like walks. */
export const looksLikeWalk = (name: string) => /walk|pram|stroll|buggy|push ?chair|kävely|vaunu/i.test(name);

// ---------- Bebig API (her own session; read-only) ----------

export const bebigConfigured = () => syncMode() === 'remote' && !!config.bebig?.supabaseUrl && !!config.bebig?.supabaseAnonKey;
const cfg = (): BebigConfig => { if (!config.bebig) throw new Error('Walks from Bebig aren’t available in this version.'); return config.bebig; };
const base = () => cfg().supabaseUrl.replace(/\/$/, '');

async function gotrue(path: string, body: any) {
  const r = await fetch(`${base()}/auth/v1/${path}`, { method: 'POST', headers: { apikey: cfg().supabaseAnonKey, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e: any = new Error(j.error_description || j.msg || j.message || 'Couldn’t sign in to Bebig'); e.status = r.status; throw e; }
  return j;
}
const toTokens = (j: any) => ({ access_token: j.access_token as string, refresh_token: j.refresh_token as string, expires_at: Date.now() + (j.expires_in ?? 3600) * 1000 });

let refreshing: Promise<void> | null = null;
async function token(): Promise<string> {
  const link = myBebigLink(); if (!link || link.needs_sign_in) throw new Error('Sign in to Bebig again');
  if (Date.now() < link.expires_at - 60000) return link.access_token;
  refreshing ??= (async () => {
    const run = async () => {
      const cur = myBebigLink(); if (!cur) return;
      if (Date.now() < cur.expires_at - 60000) return; // another tab refreshed it
      try { patchBebigLink(toTokens(await gotrue('token?grant_type=refresh_token', { refresh_token: cur.refresh_token }))); }
      catch (e: any) {
        if (e.status === 400 || e.status === 401 || /refresh token|already used|not found|expired/i.test(e.message || '')) patchBebigLink({ needs_sign_in: true, last_error: 'Sign in to Bebig again to keep bringing in walks.' });
        throw e;
      }
    };
    const locks = (navigator as any).locks;
    await (locks?.request ? locks.request('momig-bebig-refresh', run) : run());
  })().finally(() => { refreshing = null; });
  await refreshing;
  const after = myBebigLink(); if (!after || after.needs_sign_in) throw new Error('Sign in to Bebig again');
  return after.access_token;
}

async function rest(method: 'GET' | 'POST', path: string, body?: any): Promise<any> {
  const r = await fetch(`${base()}/rest/v1/${path}`, {
    method, headers: { apikey: cfg().supabaseAnonKey, Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (r.status === 401) { patchBebigLink({ expires_at: 0 }); }
  if (!r.ok) { const j = await r.json().catch(() => ({})); const e: any = new Error(j.message || `Bebig: HTTP ${r.status}`); e.status = r.status; throw e; }
  return r.json().catch(() => null);
}

export interface BebigTracker { tracker_id: string; name: string; baby: string }

/** Her Bebig "How long" trackers, with the baby's first name (to tell two babies' walk trackers apart). */
export async function fetchTrackers(): Promise<BebigTracker[]> {
  const [trackers, babies] = await Promise.all([
    rest('GET', 'extra_trackers?select=tracker_id,baby_id,name&kind=eq.duration&deleted_at=is.null&order=name.asc') as Promise<any[]>,
    rest('GET', 'baby_profiles?select=baby_id,name') as Promise<any[]>,
  ]);
  const names = new Map((babies ?? []).map(b => [b.baby_id, String(b.name ?? '').split(' ')[0]]));
  return (trackers ?? []).map(t => ({ tracker_id: t.tracker_id, name: t.name, baby: names.get(t.baby_id) ?? '' }));
}

/** Bebig Plus for any family she belongs to (one plan per family in Bebig). */
async function fetchBebigPlus(bebigUid: string) {
  const rows = (await rest('GET', `baby_access?select=baby_id&user_id=eq.${bebigUid}&invitation_status=eq.accepted`) as any[]) ?? [];
  const answers = await Promise.all([...new Set(rows.map(r => r.baby_id))].map(b => rest('POST', 'rpc/plus_status', { b }).catch(() => null)));
  return combineBebigPlus(answers, Date.now());
}

// ---------- connecting ----------

/** Signs in to Bebig and links it to this Momig account on this phone. */
export async function connectBebig(email: string, password: string, captchaToken?: string | null): Promise<BebigTracker[]> {
  const uid = currentUserId(); if (!uid) throw new Error('Not signed in');
  const j = await gotrue('token?grant_type=password', { email: email.trim().toLowerCase(), password, ...(captchaToken ? { gotrue_meta_security: { captcha_token: captchaToken } } : {}) })
    .catch((e: any) => { throw new Error(/invalid login|credentials/i.test(e.message) ? 'That email and password don’t match a Bebig account.' : e.message); });
  const prev = myBebigLink();
  const same = prev?.user_id === j.user.id;
  setBebigLink({
    momig_user_id: uid, user_id: j.user.id, email: j.user.email, ...toTokens(j), needs_sign_in: false,
    tracker_ids: same ? prev!.tracker_ids : [], cursor: same ? prev!.cursor : null,
    last_import_at: same ? prev!.last_import_at : null, last_error: null, plus: same ? prev!.plus : null,
  });
  const trackers = await fetchTrackers();
  if (!same) chooseTrackers(trackers.filter(t => looksLikeWalk(t.name)).map(t => t.tracker_id));
  return trackers;
}

/** Which Bebig trackers count as walks. A new choice reads the whole history again (nothing is saved twice). */
export function chooseTrackers(ids: string[]) {
  const link = myBebigLink(); if (!link) return;
  const next = [...new Set(ids)].sort();
  if (next.join() === [...link.tracker_ids].sort().join()) return;
  patchBebigLink({ tracker_ids: next, cursor: null });
}

/** Unlinks Bebig on this phone. Walks already brought in stay. */
export async function disconnectBebig() {
  const link = myBebigLink(); if (!link) return;
  try { await fetch(`${base()}/auth/v1/logout`, { method: 'POST', headers: { apikey: cfg().supabaseAnonKey, Authorization: `Bearer ${link.access_token}` } }); } catch { /* offline: the token just expires */ }
  setBebigLink(null);
}

// ---------- importing ----------

/** Whether walks from Bebig are unlocked right now (uses the last known plan; refreshed on each import). */
export function walkAccess(now = Date.now()): Access {
  const s = getState();
  return access('bebig_walks', now, s.momigPlus, myBebigLink(s)?.plus, config.earlyAccessUntil);
}

let running: Promise<number> | null = null;
/** Brings in new and changed walks. Returns how many entries changed here. Safe to call often. */
export function importWalks(): Promise<number> {
  return running ??= run().finally(() => { running = null; });
}
async function run(): Promise<number> {
  const link = myBebigLink(); const uid = currentUserId();
  if (!bebigConfigured() || !link || !uid || link.needs_sign_in || typeof navigator !== 'undefined' && !navigator.onLine) return 0;
  try {
    const [mp, bp] = await Promise.all([momigPlusStatus(), fetchBebigPlus(link.user_id).catch(() => undefined)]);
    if (mp) setMomigPlus(mp);
    if (bp !== undefined) patchBebigLink({ plus: bp });
    if (!walkAccess().allowed) { patchBebigLink({ last_error: null }); return 0; }
    if (!link.tracker_ids.length) return 0;
    let changed = 0;
    let cursor = myBebigLink()?.cursor ?? null;
    for (let page = 0; page < 200; page++) {
      // the first page starts 5 minutes before the cursor (a write that committed late can carry an earlier
      // server time); entries seen twice change nothing
      const from = !cursor ? '' : page === 0 ? afterFilter(new Date(Date.parse(cursor.ts) - 300000).toISOString(), '', 'extra_id') : afterFilter(cursor.ts, cursor.id, 'extra_id');
      const q = [
        'select=extra_id,tracker_id,datetime,duration_seconds,created_by,deleted_at,server_updated_at',
        `created_by=eq.${link.user_id}`, `tracker_id=in.(${link.tracker_ids.join(',')})`,
        from,
        'order=server_updated_at.asc,extra_id.asc', `limit=${PAGE}`,
      ].filter(Boolean).join('&');
      const rows = (await rest('GET', `extra_entries?${q}`) as BebigWalk[]) ?? [];
      const cur = myBebigLink();
      if (!cur || cur.user_id !== link.user_id || cur.tracker_ids.join() !== link.tracker_ids.join()) return changed; // changed meanwhile
      for (const a of planImport(rows, getState().move, uid, link.user_id, link.tracker_ids)) {
        if (a.op === 'add') addEntry('move', { kind: 'pram_walk', minutes: a.minutes, at: a.at, source: 'bebig' }, a.id);
        else if (a.op === 'update') updateEntry('move', a.id, { minutes: a.minutes, at: a.at });
        else deleteEntry('move', a.id);
        changed++;
      }
      if (rows.length) { const last = rows[rows.length - 1]; cursor = { ts: last.server_updated_at, id: last.extra_id }; patchBebigLink({ cursor }); }
      if (rows.length < PAGE) break;
    }
    patchBebigLink({ last_import_at: new Date().toISOString(), last_error: null });
    return changed;
  } catch (e: any) {
    if (myBebigLink()) patchBebigLink({ last_error: myBebigLink()!.needs_sign_in ? 'Sign in to Bebig again to keep bringing in walks.' : 'Couldn’t reach Bebig. Trying again soon.' });
    return 0;
  }
}

let started = false;
/** Every 5 minutes and when Momig comes back to the screen. */
export function startWalkImport() {
  if (started || !bebigConfigured()) return; started = true;
  const go = () => { importWalks().catch(() => {}); };
  setInterval(go, 5 * 60000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') go(); });
  window.addEventListener('online', go);
  setTimeout(go, 3000);
}
