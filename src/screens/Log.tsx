import React, { useEffect, useState } from 'react';
import { Sheet, Field, Chip, useToast } from '../ui/ui';
import { useMe, type Me } from '../ui/me';
import { routineById, LEVEL_LABEL } from '../lib/routines';
import { FEELS } from './Exercises';
import { addEntry, updateEntry, deleteEntry, restoreEntry, getState, useStore, favourites, isFavourite, saveFavourite, removeFavourite } from '../lib/store';
import { builtInFoods, searchFoods, portionOf, portionText, displayName, SIZES, type DbFood, type Size } from '../lib/fooddb';
import { searchPackaged } from '../lib/off';
import { IStar } from '../ui/icons';
import { QUICK_PICKS } from '../lib/foods';
import { recentFoods, repeatFoods, dayData, glassesOf, atOnDay } from '../lib/calc';
import { todayKey, toLocalInput, fromLocalInput, formatTime, formatDateKey, dateKey } from '../lib/time';
import { MOVE_KINDS, MAX_FAVOURITES, type EntryTable, type FoodEntry, type FoodSource, type Portion, type MoveEntry, type MoveKind, type WaterEntry, type Feel } from '../lib/types';
import { addGlass, removeGlass } from './Today';

export function LogSheets({ open, onClose }: { open: { kind: EntryTable; id?: string; day?: string } | null; onClose: () => void }) {
  const me = useMe();
  const tz = me?.settings.timezone ?? 'UTC';
  // an earlier day (from the Week tab): new entries default to that day; today is just "today"
  const day = open?.day && me && open.day !== todayKey(tz) ? open.day : undefined;
  const on = day ? ` · ${formatDateKey(day, 'short')}` : '';
  const title = !open ? '' : open.kind === 'food' ? (open.id ? 'Edit food' : 'Log food' + on) : open.kind === 'move' ? (open.id ? 'Edit movement' : 'Log movement' + on) : 'Water' + on;
  return (
    <Sheet open={!!open && !!me} onClose={onClose} title={title}>
      {open && me && (open.kind === 'food' ? <FoodForm key={(open.id ?? 'new') + (day ?? '')} me={me} id={open.id} day={day} onDone={onClose} />
        : open.kind === 'move' ? <MoveForm key={(open.id ?? 'new') + (day ?? '')} me={me} id={open.id} day={day} onDone={onClose} />
        : <WaterPanel me={me} id={open.id} day={day} onDone={onClose} />)}
    </Sheet>
  );
}

/** "When" for an entry: today by default; earlier days allowed, the future isn't. */
function When({ value, onChange, tz }: { value: string; onChange: (v: string) => void; tz: string }) {
  const [date, time] = value.split('T');
  return (
    <div className="two">
      <Field label="Day"><input type="date" max={todayKey(tz)} value={date} onChange={e => onChange(`${e.target.value}T${time}`)} required /></Field>
      <Field label="Time"><input type="time" value={time} onChange={e => onChange(`${date}T${e.target.value}`)} required /></Field>
    </div>
  );
}
function parseWhen(v: string, tz: string): string {
  const at = fromLocalInput(v, tz);
  if (Date.parse(at) > Date.now() + 60000) throw new Error('The time can’t be in the future.');
  return at;
}

function DeleteButton({ table, id, label, onDone }: { table: EntryTable; id: string; label: string; onDone: () => void }) {
  const toast = useToast();
  return <button type="button" className="btn danger block" onClick={() => { deleteEntry(table, id); onDone(); toast(`${label} removed`, { label: 'Undo', run: () => restoreEntry(table, id) }); }}>Remove</button>;
}

function FoodForm({ me, id, day, onDone }: { me: Me; id?: string; day?: string; onDone: () => void }) {
  const toast = useToast(); const s = me.settings; const tz = s.timezone; const hide = s.hide_numbers;
  const cur = id ? (getState().food[id] as FoodEntry | undefined) : undefined;
  const [name, setName] = useState(cur?.name ?? ''); const [kcal, setKcal] = useState(cur?.kcal != null ? String(cur.kcal) : '');
  const [source, setSource] = useState<FoodSource>(cur?.source ?? 'manual');
  const [when, setWhen] = useState(toLocalInput(cur?.at ?? (day ? atOnDay(day, tz) : new Date()), tz));
  const [err, setErr] = useState<string | null>(null);
  const [picked, setPicked] = useState<DbFood | null>(null); const [size, setSize] = useState<Size>(cur?.portion ?? 'medium');
  const favs = useStore(st => favourites(st));
  const [fav, setFav] = useState(() => !!cur && isFavourite(cur.name));
  const [db, setDb] = useState<DbFood[]>([]);
  const [packaged, setPackaged] = useState<{ q: string; list: DbFood[] | null; busy: boolean; err: string | null }>({ q: '', list: null, busy: false, err: null });
  useEffect(() => { let on = true; builtInFoods().then(f => { if (on) setDb(f); }); return () => { on = false; }; }, []);

  const recent = recentFoods(me.all.food).filter(r => !QUICK_PICKS.some(q => q.name.toLowerCase() === r.name.toLowerCase()) && !isFavourite(r.name));
  const again = cur || day ? [] : repeatFoods(me.all.food, tz); // "Again today?" is about today
  const q = name.trim();
  const typing = !cur && !picked && q.length >= 2;
  const mine = typing ? [...favs.map(f => ({ ...f, fav: true })), ...recent.map(r => ({ ...r, portion: null, fav: false }))].filter(f => f.name.toLowerCase().includes(q.toLowerCase())).slice(0, 4) : [];
  const found = typing ? searchFoods(db, q, 6) : [];

  const fill = (n: string, c: number | null, src: FoodSource) => { setName(n); setKcal(c != null ? String(c) : ''); setSource(src); setPicked(null); setErr(null); };
  const choose = (f: DbFood) => { setPicked(f); setName(f.brand ? `${f.name} (${f.brand})` : displayName(f.name)); setSource(f.from); setSize('medium'); if (!hide) setKcal(String(portionOf(f, 'medium').kcal)); setErr(null); };
  const resize = (z: Size) => { setSize(z); if (picked && !hide) setKcal(String(portionOf(picked, z).kcal)); };
  /** One tap: a favourite or yesterday's food is logged now, with Undo. The sheet stays open for the rest of the meal. */
  const quickLog = (f: { name: string; kcal: number | null; portion?: Portion | null }, src: FoodSource) => {
    let at: string; try { at = parseWhen(when, tz); } catch (e: any) { return setErr(e.message); } // the day and time in the form
    const nid = addEntry('food', { name: f.name, kcal: hide ? null : f.kcal, source: src, at, ...(f.portion ? { portion: f.portion } : {}) });
    toast(`${f.name} logged`, { label: 'Undo', run: () => deleteEntry('food', nid) });
  };
  const searchOff = async () => {
    setPackaged({ q, list: null, busy: true, err: null });
    try { setPackaged({ q, list: await searchPackaged(q), busy: false, err: null }); }
    catch (e: any) { setPackaged({ q, list: null, busy: false, err: e?.message || 'Couldn’t search packaged food.' }); }
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault(); setErr(null);
    const n = name.trim(); if (!n) return setErr('What did you have?');
    if (n.length > 120) return setErr('Please keep the name under 120 characters.');
    let k: number | null = null;
    if (!hide && kcal.trim()) { k = Number(kcal); if (!Number.isInteger(k) || k < 0 || k > 5000) return setErr('Calories should be a whole number up to 5,000.'); }
    if (hide && cur) k = cur.kcal; // hidden numbers stay as they were
    let at: string; try { at = parseWhen(when, tz); } catch (e: any) { return setErr(e.message); }
    // the portion is only sent for a database food (older entries and servers without 0004 never see the column)
    const portion: { portion?: Portion } = picked && !hide ? { portion: size } : cur?.portion ? { portion: cur.portion } : {};
    if (cur) { updateEntry('food', cur.food_id, { name: n, kcal: k, source, at, ...portion }); toast('Saved'); }
    else { addEntry('food', { name: n, kcal: k, source, at, ...portion }); toast('Food logged'); }
    const favPortion: Portion | null = 'portion' in portion ? portion.portion ?? null : null;
    if (fav) { if (!saveFavourite({ name: n, kcal: k, portion: favPortion })) toast(`You have ${MAX_FAVOURITES} favourites. Remove one in Settings to add another.`); }
    else if (cur && isFavourite(cur.name)) removeFavourite(cur.name);
    onDone();
  };
  const estimateNote = picked ? (picked.from === 'usda' ? 'Estimate from USDA FoodData Central. Change it if you know better.' : 'From the label, via Open Food Facts. Change it if you know better.')
    : source === 'pick' ? 'Typical estimate. Edit it if you know better.' : null;
  return (
    <form onSubmit={save} style={{ display: 'contents' }}>
      <div className={hide ? '' : 'two-one'}>
        <Field label="What"><input value={name} maxLength={120} onChange={e => { setName(e.target.value); setSource('manual'); setPicked(null); }} placeholder="e.g. Porridge with berries" autoFocus={!cur} /></Field>
        {!hide && <Field label="kcal" hint="(optional)"><input inputMode="numeric" value={kcal} onChange={e => setKcal(e.target.value.replace(/[^\d]/g, '').slice(0, 4))} /></Field>}
      </div>
      {!hide && estimateNote && <p className="tiny muted" style={{ marginTop: '-.5rem' }}>{estimateNote}</p>}

      {picked && !hide && <div className="field"><span className="field-label">How much? <em>roughly</em></span>
        <div className="chips" role="radiogroup" aria-label="Portion">{SIZES.map(z => <Chip key={z.value} on={size === z.value} onClick={() => resize(z.value)}>{z.label}<b>{portionOf(picked, z.value).kcal}</b></Chip>)}</div>
        <span className="tiny muted">{SIZES.find(z => z.value === size)!.label}: {portionText(picked, size)}</span></div>}

      {typing && <div className="field"><span className="field-label">Suggestions</span>
        {!!mine.length && <div className="chips">{mine.map(f => <Chip key={f.name} onClick={() => fill(f.name, f.kcal, f.fav ? 'favourite' : 'recent')}>{f.fav && <IStar size={14} />}{f.name}{!hide && f.kcal != null && <b>{f.kcal}</b>}</Chip>)}</div>}
        {!!found.length && <div className="card list food-results">{found.map(f => <FoodRow key={f.name} f={f} hide={hide} onPick={choose} />)}</div>}
        {!found.length && !mine.length && <span className="tiny muted">Nothing in the built-in list{db.length ? '' : ' (it loads once you’re online)'}. You can still add it as you typed it.</span>}
        {packaged.q === q && packaged.list ? (packaged.list.length ? <div className="card list food-results">{packaged.list.map(f => <FoodRow key={f.name + f.brand} f={f} hide={hide} onPick={choose} />)}</div>
          : <span className="tiny muted">No packaged food found for “{q}”.</span>)
          : <button type="button" className="link small" disabled={packaged.busy} onClick={searchOff}>{packaged.busy ? 'Searching…' : `Search packaged food for “${q}”`}</button>}
        {packaged.q === q && packaged.err && <span className="tiny muted" role="alert">{packaged.err}</span>}
      </div>}

      {!cur && !q && !!favs.length && <div className="field"><span className="field-label">Favourites <em>one tap logs it now</em></span>
        <div className="chips">{favs.map(f => <Chip key={f.name} onClick={() => quickLog(f, 'favourite')}><IStar size={14} />{f.name}{!hide && f.kcal != null && <b>{f.kcal}</b>}</Chip>)}</div></div>}
      {!cur && !q && !!again.length && <div className="field"><span className="field-label">Again today? <em>from yesterday, one tap</em></span>
        <div className="chips">{again.map(f => <Chip key={f.name} onClick={() => quickLog(f, 'repeat')}>{f.name}{!hide && f.kcal != null && <b>{f.kcal}</b>}</Chip>)}</div></div>}
      {!cur && !q && !!recent.length && <div className="field"><span className="field-label">Your recent foods</span>
        <div className="chips">{recent.map(r => <Chip key={r.name} onClick={() => fill(r.name, r.kcal, 'recent')}>{r.name}{!hide && r.kcal != null && <b>{r.kcal}</b>}</Chip>)}</div></div>}
      {!cur && !q && <div className="field"><span className="field-label">Quick picks {!hide && <em>typical estimates</em>}</span>
        <div className="chips">{QUICK_PICKS.map(p => <Chip key={p.name} onClick={() => fill(p.name, p.kcal, 'pick')}>{p.name}{!hide && <b>{p.kcal}</b>}</Chip>)}</div></div>}

      <When value={when} onChange={setWhen} tz={tz} />
      <label className="row check-row" style={{ padding: 0 }}><span className="row-main"><span className="row-title"><IStar size={16} /> Save as a favourite</span><span className="row-sub">Then it’s one tap next time</span></span>
        <input type="checkbox" checked={fav} onChange={e => setFav(e.target.checked)} /></label>
      {err && <div className="alert error" role="alert">{err}</div>}
      <button className="btn primary block">{cur ? 'Save' : 'Add'}</button>
      {cur && <DeleteButton table="food" id={cur.food_id} label="Food" onDone={onDone} />}
      {typing && <p className="tiny muted center" style={{ margin: 0 }}>Food data: USDA FoodData Central (public domain) and Open Food Facts (ODbL).</p>}
    </form>
  );
}

function FoodRow({ f, hide, onPick }: { f: DbFood; hide: boolean; onPick: (f: DbFood) => void }) {
  return <button type="button" className="row tap" onClick={() => onPick(f)}>
    <span className="row-main"><span className="row-title">{displayName(f.name)}</span><span className="row-sub">{[f.brand, hide ? null : `about ${portionOf(f, 'medium').kcal} kcal for ${f.portion ? f.portion.label : '100 g'}`].filter(Boolean).join(' · ')}</span></span>
  </button>;
}

const MINUTES = [5, 10, 15, 20, 30, 45];
function MoveForm({ me, id, day, onDone }: { me: Me; id?: string; day?: string; onDone: () => void }) {
  const toast = useToast(); const tz = me.settings.timezone;
  const cur = id ? (getState().move[id] as MoveEntry | undefined) : undefined;
  const routine = routineById(cur?.routine_id);
  const [kind, setKind] = useState<MoveKind>(cur?.kind ?? 'walk');
  const [feel, setFeel] = useState<Feel | null>(cur?.feel ?? null);
  const [mins, setMins] = useState(String(cur?.minutes ?? 20));
  const [when, setWhen] = useState(toLocalInput(cur?.at ?? (day ? atOnDay(day, tz) : new Date()), tz));
  const [err, setErr] = useState<string | null>(null);
  const save = (e: React.FormEvent) => {
    e.preventDefault(); setErr(null);
    const m = Number(mins); if (!Number.isInteger(m) || m < 1 || m > 600) return setErr('Minutes should be between 1 and 600.');
    let at: string; try { at = parseWhen(when, tz); } catch (e: any) { return setErr(e.message); }
    if (cur && routine) { updateEntry('move', cur.move_id, { minutes: m, at, feel }); toast('Saved'); }
    else if (cur) { updateEntry('move', cur.move_id, { kind, minutes: m, at }); toast('Saved'); }
    else { addEntry('move', { kind, minutes: m, at }); toast('Nice, movement logged'); }
    onDone();
  };
  if (cur?.source === 'bebig') return (
    <>
      <p style={{ margin: 0 }}><strong>Pram walk</strong> <span className="muted small">· {cur.minutes} min at {formatTime(cur.at, tz)}</span></p>
      <p className="muted small">From Bebig. To change it, change it in Bebig and it updates here. Removing it here only removes it from Momig.</p>
      <DeleteButton table="move" id={cur.move_id} label="Walk" onDone={onDone} />
    </>
  );
  return (
    <form onSubmit={save} style={{ display: 'contents' }}>
      {routine ? <>
        <p style={{ margin: 0 }}><strong>{routine.title}</strong> <span className="muted small">· gentle exercise, {LEVEL_LABEL[routine.level].toLowerCase()}</span></p>
        <div className="field"><span className="field-label">How did it feel? <em>optional</em></span>
          <div className="chips">{FEELS.map(f => <Chip key={f.value} on={feel === f.value} onClick={() => setFeel(feel === f.value ? null : f.value)}>{f.label}</Chip>)}</div></div>
      </> : <div className="field"><span className="field-label">What did you do?</span>
        <div className="chips" role="radiogroup" aria-label="Kind of movement">{MOVE_KINDS.map(k => <Chip key={k.value} on={kind === k.value} onClick={() => setKind(k.value)}>{k.label}</Chip>)}</div></div>}
      <div className="field"><span className="field-label">How long?</span>
        <div className="chips">{MINUTES.map(m => <Chip key={m} on={mins === String(m)} onClick={() => setMins(String(m))}>{m} min</Chip>)}</div>
        <input aria-label="Minutes" inputMode="numeric" value={mins} onChange={e => setMins(e.target.value.replace(/[^\d]/g, '').slice(0, 3))} style={{ maxWidth: '8rem' }} />
      </div>
      <When value={when} onChange={setWhen} tz={tz} />
      <p className="tiny muted">Every bit counts, including a walk to the shop. If you’re unsure what’s right for your recovery, check with your midwife or doctor.</p>
      {err && <div className="alert error" role="alert">{err}</div>}
      <button className="btn primary block">{cur ? 'Save' : 'Add'}</button>
      {cur && <DeleteButton table="move" id={cur.move_id} label="Movement" onDone={onDone} />}
    </form>
  );
}

function WaterPanel({ me, id, day, onDone }: { me: Me; id?: string; day?: string; onDone: () => void }) {
  const toast = useToast(); const s = me.settings; const tz = s.timezone;
  const key = day ?? todayKey(tz);
  const d = dayData(me.all, key, tz); const n = glassesOf(d.water);
  const glass = id ? (getState().water[id] as WaterEntry | undefined) : undefined;
  if (glass && !glass.deleted_at) return (
    <>
      <p className="muted">Glass of water on {formatDateKey(dateKey(glass.at, tz), 'short')} at {formatTime(glass.at, tz)} · {glass.ml} ml</p>
      <DeleteButton table="water" id={glass.water_id} label="Glass" onDone={onDone} />
    </>
  );
  const add = () => { addGlass(s, day ? atOnDay(day, tz) : undefined); toast(n + 1 === s.water_goal ? 'Water goal reached' : 'Glass logged'); };
  return (
    <>
      <p className="muted">{n} of {s.water_goal} glasses {day ? `on ${formatDateKey(day, 'short')}` : 'today'} · {s.glass_ml} ml each</p>
      <div className="btn-row">
        <button className="btn soft" disabled={!n} onClick={() => { const rid = removeGlass(d); if (rid) toast('Glass removed', { label: 'Undo', run: () => restoreEntry('water', rid) }); }}>− 1</button>
        <button className="btn primary" style={{ flex: 2 }} onClick={add}>+ 1 glass</button>
      </div>
      <button className="link small" style={{ alignSelf: 'center' }} onClick={onDone}>Done</button>
    </>
  );
}
