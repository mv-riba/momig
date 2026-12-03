// The Week tab: weekly summaries (the last 7 days, and back 7 days at a time) or a month calendar with a dot for each
// tracker logged on a day. Both go back as far as she has logged (at least 3 months); tapping a day opens the day view.
import React, { useState } from 'react';
import { useMe, useNav } from '../ui/me';
import { Disclaimer } from '../ui/ui';
import { IHeart, IBack, IChevron } from '../ui/icons';
import { week, smallWins, weekLabel, type WeekDay } from '../lib/calc';
import { formatDateKey, todayKey, addDays, parseKey } from '../lib/time';
import { CalendarCard, historyStart } from './Day';

type View = 'week' | 'calendar';
const VIEW_KEY = 'momig:history-view';
const readView = (): View => { try { return localStorage.getItem(VIEW_KEY) === 'calendar' ? 'calendar' : 'week'; } catch { return 'week'; } };

function Bars({ title, unit, days, value, tone, onDay }: { title: string; unit: string; days: WeekDay[]; value: (d: WeekDay) => number; tone: 'food' | 'water' | 'move'; onDay: (k: string) => void }) {
  const max = Math.max(1, ...days.map(value));
  return (
    <div className="card">
      <div className="sec-head" style={{ margin: 0, alignItems: 'baseline' }}><h2>{title}</h2><span className="small muted">{unit}</span></div>
      <div className={`bars bars-${tone}`} role="list">
        {days.map(d => { const v = value(d); return (
          <button key={d.key} type="button" className={`bar ${d.today ? 'today' : ''} ${d.future ? 'future' : ''}`} role="listitem" disabled={d.future}
            onClick={() => onDay(d.key)} aria-label={`${formatDateKey(d.key, 'weekday')}: ${v} ${unit}. Open the day`}>
            <span aria-hidden="true">{v ? v.toLocaleString('en-GB') : ''}</span>
            <i style={{ height: `${Math.round((v / max) * 70)}%` }} aria-hidden="true" />
            <b aria-hidden="true">{d.label}</b>
          </button>
        ); })}
      </div>
    </div>
  );
}

function Stepper({ label, onPrev, onNext, prevOff, nextOff, prevLabel, nextLabel }: { label: string; onPrev: () => void; onNext: () => void; prevOff: boolean; nextOff: boolean; prevLabel: string; nextLabel: string }) {
  return (
    <div className="stepper">
      <button className="icon-btn" aria-label={prevLabel} disabled={prevOff} onClick={onPrev}><IBack size={20} /></button>
      <strong aria-live="polite">{label}</strong>
      <button className="icon-btn" aria-label={nextLabel} disabled={nextOff} onClick={onNext}><IChevron size={20} /></button>
    </div>
  );
}

export function Week() {
  const me = useMe(); const nav = useNav();
  const [view, setViewState] = useState<View>(readView);
  const [weeksBack, setWeeksBack] = useState(0);
  if (!me) return null;
  const s = me.settings; const tz = s.timezone; const today = todayKey(tz);
  const first = historyStart(me.all, tz, today);
  const setView = (v: View) => { setViewState(v); try { localStorage.setItem(VIEW_KEY, v); } catch { /* */ } };
  const openDay = (key: string) => nav.push({ name: 'day', key });
  const none = !s.track_food && !s.track_water && !s.track_move;

  return (
    <>
      <h1>Your week</h1>
      <p className="muted small" style={{ marginTop: '-.5rem' }}>Patterns, not grades. A gap just means you didn’t log.</p>
      <div className="seg" role="tablist" aria-label="View">
        <button role="tab" aria-selected={view === 'week'} className={`seg-opt ${view === 'week' ? 'on' : ''}`} onClick={() => setView('week')}>Week</button>
        <button role="tab" aria-selected={view === 'calendar'} className={`seg-opt ${view === 'calendar' ? 'on' : ''}`} onClick={() => setView('calendar')}>Calendar</button>
      </div>
      {none && <div className="empty small">Nothing is being tracked, so there’s nothing to show. That’s fine.</div>}
      {!none && (view === 'week'
        ? <WeekView weeksBack={weeksBack} setWeeksBack={setWeeksBack} first={first} today={today} onDay={openDay} />
        : <>
          <CalendarCard onSelect={openDay} />
          <p className="tiny muted center">Tap a day to see what you logged, change something or add what you forgot.</p>
        </>)}
      <Disclaimer />
    </>
  );
}

/** The last 7 days ending today (as before), and the 7 days before that, and so on. */
function WeekView({ weeksBack, setWeeksBack, first, today, onDay }: { weeksBack: number; setWeeksBack: (n: number) => void; first: string; today: string; onDay: (k: string) => void }) {
  const me = useMe()!; const s = me.settings; const tz = s.timezone;
  const end = addDays(today, -7 * weeksBack); const start = addDays(end, -6);
  const days = week(me.all, tz, end, today);
  const wins = smallWins(days, s, weeksBack === 0 ? 'this week' : 'that week');
  const label = weeksBack === 0 ? 'Last 7 days' : weekLabel(start, parseKey(today).y);
  return <>
    <Stepper label={label} prevOff={start <= first} nextOff={weeksBack === 0} onPrev={() => setWeeksBack(weeksBack + 1)} onNext={() => setWeeksBack(weeksBack - 1)} prevLabel="7 days before" nextLabel="7 days after" />
    {s.track_food && (s.hide_numbers
      ? <Bars title="Food" unit="items" days={days} value={d => d.foods} tone="food" onDay={onDay} />
      : <Bars title="Food" unit="kcal" days={days} value={d => d.kcal} tone="food" onDay={onDay} />)}
    {s.track_water && <Bars title="Water" unit="glasses" days={days} value={d => d.glasses} tone="water" onDay={onDay} />}
    {s.track_move && <Bars title="Movement" unit="minutes" days={days} value={d => d.minutes} tone="move" onDay={onDay} />}
    {wins.map(w => <div key={w} className="win"><IHeart size={18} /><span>{w}</span></div>)}
    <p className="tiny muted center">Tap a day to open it.</p>
  </>;
}
