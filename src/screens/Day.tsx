// The day view, like Bebig's Calendar screen: the month calendar above, the day's summary tiles (only for what she
// logged), everything logged that day (tap to change or remove), and buttons to add food, water or movement to that
// day, for the trackers she has switched on. Opens from the Week tab; its calendar card is also the Calendar view.
import React, { useEffect, useState } from 'react';
import { useMe, useNav } from '../ui/me';
import { Page } from '../ui/ui';
import { IBack, IChevron, IFood, IWater, IMove } from '../ui/icons';
import { Timeline } from './Today';
import { dayData, timeline, kcalOf, glassesOf, litresOf, minutesOf, monthGrid, dayMarks, firstLoggedDay, type DayData } from '../lib/calc';
import { todayKey, addDays, formatDateKey, parseKey, monthName } from '../lib/time';
import { moveLabel, type Settings } from '../lib/types';

export const dayTitle = (key: string, today: string) => key === today ? 'Today' : key === addDays(today, -1) ? 'Yesterday' : formatDateKey(key);

/** "1,850 kcal · 6 glasses · 30 min moving", only for trackers that are on; no calories with Hide numbers. */
export function daySummary(d: DayData, s: Settings): string {
  const parts: string[] = [];
  if (s.track_food && d.food.length) parts.push(s.hide_numbers ? `${d.food.length} food${d.food.length === 1 ? '' : 's'}` : `${kcalOf(d.food).toLocaleString('en-GB')} kcal`);
  if (s.track_water && d.water.length) parts.push(`${glassesOf(d.water)} glass${glassesOf(d.water) === 1 ? '' : 'es'}`);
  if (s.track_move && d.move.length) parts.push(`${minutesOf(d.move)} min moving`);
  return parts.join(' · ') || 'Nothing logged';
}

/** How far back the history goes: her first entry, and at least 3 months (to add something she forgot). */
export function historyStart(all: DayData, tz: string, today: string) {
  const logged = firstLoggedDay(all, tz); const floor = addDays(today, -91);
  return logged && logged < floor ? logged : floor;
}

const WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
type Kind = 'food' | 'water' | 'move';
const TRACK = { food: 'track_food', water: 'track_water', move: 'track_move' } as const;
const KIND_LABEL = { food: 'Food', water: 'Water', move: 'Movement' };

/** The month calendar. With `sel` (the day view), the picked day is filled in; without (the Week tab), a tap opens a day. */
export function CalendarCard({ sel, onSelect }: { sel?: string; onSelect: (k: string) => void }) {
  const me = useMe()!; const s = me.settings; const tz = s.timezone; const today = todayKey(tz);
  const [view, setView] = useState(() => { const { y, m } = parseKey(sel ?? today); return { y, m }; });
  useEffect(() => { if (!sel) return; const { y, m } = parseKey(sel); setView(v => (v.y === y && v.m === m ? v : { y, m })); }, [sel]);
  const start = parseKey(historyStart(me.all, tz, today)); const t = parseKey(today);
  const idx = view.y * 12 + view.m - 1;
  const move = (d: number) => setView(v => { const i = v.y * 12 + v.m - 1 + d; return { y: Math.floor(i / 12), m: (i % 12) + 1 }; });
  const marks = dayMarks(me.all, tz, s);
  const kinds = (['food', 'water', 'move'] as Kind[]).filter(k => s[TRACK[k]]);
  return (
    <div className="card cal">
      <div className="cal-nav">
        <button className="icon-btn" aria-label="Previous month" disabled={idx <= start.y * 12 + start.m - 1} onClick={() => move(-1)}><IBack /></button>
        <strong aria-live="polite">{monthName(view.m)} {view.y}</strong>
        <button className="icon-btn" aria-label="Next month" disabled={idx >= t.y * 12 + t.m - 1} onClick={() => move(1)}><IChevron /></button>
      </div>
      <div className="cal-grid" role="grid" aria-label={`${monthName(view.m)} ${view.y}`}>
        {WD.map(d => <span key={d} className="cal-wd" aria-hidden="true">{d}</span>)}
        {monthGrid(view.y, view.m).flat().map((k, i) => k ? (
          <button key={k} role="gridcell" aria-selected={sel ? k === sel : undefined} disabled={k > today}
            aria-label={`${formatDateKey(k)}${marks.get(k)?.size ? `, ${kinds.filter(x => marks.get(k)!.has(x)).map(x => KIND_LABEL[x].toLowerCase()).join(', ')} logged` : ''}`}
            className={`cal-day ${k === sel ? 'sel' : ''} ${k === today ? 'today' : ''} ${k > today ? 'future' : ''}`} onClick={() => onSelect(k)}>
            <span className="cal-num">{parseKey(k).d}</span>
            <span className="cal-dots">{kinds.map(x => marks.get(k)?.has(x) ? <i key={x} className={`dot dot-${x}`} /> : null)}</span>
          </button>
        ) : <span key={'e' + i} />)}
      </div>
      {kinds.length > 0 && <div className="cal-key" aria-hidden="true">{kinds.map(x => <span key={x}><i className={`dot dot-${x}`} />{KIND_LABEL[x]}</span>)}</div>}
      {sel ? (view.y !== t.y || view.m !== t.m || sel !== today) && <button className="link small center-block" onClick={() => { onSelect(today); setView({ y: t.y, m: t.m }); }}>Return to today</button>
        : (view.y !== t.y || view.m !== t.m) && <button className="link small center-block" onClick={() => setView({ y: t.y, m: t.m })}>Back to this month</button>}
    </div>
  );
}

/** Summary tiles, as in Bebig: one for each tracker she logged that day. */
function SummaryTiles({ d, s }: { d: DayData; s: Settings }) {
  const tiles: React.ReactNode[] = [];
  const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
  if (s.track_food && d.food.length) tiles.push(s.hide_numbers
    ? <div key="f" className="ds ds-food"><IFood size={20} /><strong>{d.food.length}</strong><span>{d.food.length === 1 ? 'Food' : 'Foods'}</span></div>
    : <div key="f" className="ds ds-food"><IFood size={20} /><strong>{kcalOf(d.food).toLocaleString('en-GB')}</strong><span>kcal · {n(d.food.length, 'item', 'items')}</span></div>);
  if (s.track_water && d.water.length) tiles.push(<div key="w" className="ds ds-water"><IWater size={20} /><strong>{glassesOf(d.water)}</strong><span>{glassesOf(d.water) === 1 ? 'glass' : 'glasses'} · {litresOf(d.water).toFixed(1)} L</span></div>);
  if (s.track_move && d.move.length) tiles.push(<div key="m" className="ds ds-move"><IMove size={20} /><strong>{minutesOf(d.move)}</strong><span>min · {n(d.move.length, 'entry', 'entries')}</span></div>);
  if (!tiles.length) return null;
  // movement by kind in one line, like Bebig's feeds line: "Pram walk 30 min · Gentle exercise 10 min"
  const byKind = new Map<string, number>();
  if (s.track_move) for (const m of d.move) { const k = moveLabel(m.kind); byKind.set(k, (byKind.get(k) ?? 0) + m.minutes); }
  return <>
    <div className="day-summary" style={{ '--n': tiles.length } as React.CSSProperties}>{tiles}</div>
    {byKind.size > 1 && <p className="muted small" style={{ margin: 0 }}>{[...byKind].map(([k, v]) => `${k} ${v} min`).join(' · ')}</p>}
  </>;
}

export function DayView({ sel, onSelect }: { sel: string; onSelect: (k: string) => void }) {
  const me = useMe(); const nav = useNav();
  if (!me) return null;
  const s = me.settings; const tz = s.timezone; const today = todayKey(tz);
  const d = dayData(me.all, sel, tz); const items = timeline(d, s).reverse(); // a day reads morning to evening
  const none = !s.track_food && !s.track_water && !s.track_move;
  return <>
    <CalendarCard sel={sel} onSelect={onSelect} />
    <SummaryTiles d={d} s={s} />
    {items.length ? <Timeline items={items} tz={tz} />
      : <div className="empty small"><strong>Nothing logged</strong>{none ? 'Switch a tracker on in Settings to add entries.' : 'Missed something? You can add it now.'}</div>}
    {!none && <div className="add-row" aria-label="Add to this day">
      {s.track_food && <button className="btn soft small" onClick={() => nav.openLog('food', undefined, sel)}><IFood size={18} />Add food</button>}
      {s.track_water && <button className="btn soft small" onClick={() => nav.openLog('water', undefined, sel)}><IWater size={18} />Add water</button>}
      {s.track_move && <button className="btn soft small" onClick={() => nav.openLog('move', undefined, sel)}><IMove size={18} />Add movement</button>}
    </div>}
    {!!items.length && <p className="tiny muted center">Tap an entry to change or remove it.</p>}
  </>;
}

/** The day view, opened from the Week tab (a bar or a day on the calendar). Picking another day on its calendar moves to it. */
export function DayPage({ dayKey, onBack }: { dayKey: string; onBack: () => void }) {
  const [sel, setSel] = useState(dayKey);
  const me = useMe(); const today = me ? todayKey(me.settings.timezone) : dayKey;
  const title = sel === today ? `Today, ${formatDateKey(sel, 'short')}` : sel === addDays(today, -1) ? `Yesterday, ${formatDateKey(sel, 'short')}` : formatDateKey(sel);
  return <Page title={title} onBack={onBack}><DayView sel={sel} onSelect={setSel} /></Page>;
}
