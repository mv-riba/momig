// One day, from the Week tab: everything she logged that day, each entry tappable to edit or remove,
// and buttons to add something she forgot. Arrows move a day back or forward (never past today).
import React, { useState } from 'react';
import { useMe, useNav } from '../ui/me';
import { Page } from '../ui/ui';
import { IBack, IChevron, IFood, IWater, IMove } from '../ui/icons';
import { Timeline } from './Today';
import { dayData, timeline, kcalOf, glassesOf, minutesOf, type DayData } from '../lib/calc';
import { todayKey, addDays, formatDateKey } from '../lib/time';
import type { Settings } from '../lib/types';

export const dayTitle = (key: string, today: string) => key === today ? 'Today' : key === addDays(today, -1) ? 'Yesterday' : formatDateKey(key);

/** "1,850 kcal · 6 glasses · 30 min", only for trackers that are on; no calories with Hide numbers. */
export function daySummary(d: DayData, s: Settings): string {
  const parts: string[] = [];
  if (s.track_food && d.food.length) parts.push(s.hide_numbers ? `${d.food.length} food${d.food.length === 1 ? '' : 's'}` : `${kcalOf(d.food).toLocaleString('en-GB')} kcal`);
  if (s.track_water && d.water.length) parts.push(`${glassesOf(d.water)} glass${glassesOf(d.water) === 1 ? '' : 'es'}`);
  if (s.track_move && d.move.length) parts.push(`${minutesOf(d.move)} min moving`);
  return parts.join(' · ') || 'Nothing logged';
}

export function DayPage({ dayKey, onBack }: { dayKey: string; onBack: () => void }) {
  const me = useMe(); const nav = useNav();
  const [key, setKey] = useState(dayKey);
  if (!me) return null;
  const s = me.settings; const tz = s.timezone; const today = todayKey(tz);
  const d = dayData(me.all, key, tz); const items = timeline(d, s);
  const prev = addDays(key, -1), next = addDays(key, 1);
  return (
    <Page title={dayTitle(key, today)} onBack={onBack}>
      <div className="day-nav">
        <button className="link small" onClick={() => setKey(prev)} aria-label={`Day before: ${formatDateKey(prev)}`}><IBack size={16} />{formatDateKey(prev, 'short')}</button>
        {key < today && <button className="link small" onClick={() => setKey(next)} aria-label={`Day after: ${formatDateKey(next)}`}>{next === today ? 'Today' : formatDateKey(next, 'short')}<IChevron size={16} /></button>}
      </div>
      {!!items.length && <p className="muted small" style={{ margin: 0 }}>{key === today || key === addDays(today, -1) ? formatDateKey(key) + ' · ' : ''}{daySummary(d, s)}</p>}
      {items.length ? <Timeline items={items} tz={tz} /> : <div className="empty small"><strong>Nothing logged this day</strong>That’s fine. Add something if you remember it.</div>}
      <div className="add-row">
        {s.track_food && <button className="btn soft small" onClick={() => nav.openLog('food', undefined, key)}><IFood size={18} />Add food</button>}
        {s.track_water && <button className="btn soft small" onClick={() => nav.openLog('water', undefined, key)}><IWater size={18} />Water</button>}
        {s.track_move && <button className="btn soft small" onClick={() => nav.openLog('move', undefined, key)}><IMove size={18} />Add movement</button>}
      </div>
      {!s.track_food && !s.track_water && !s.track_move && <p className="small muted">Switch a tracker on in Settings to add entries.</p>}
      <p className="tiny muted center">Tap an entry to change or remove it.</p>
    </Page>
  );
}
