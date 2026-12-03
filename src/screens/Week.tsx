// The Week tab: her history, as a week (bars, Monday to Sunday) or a month calendar. Both go back as far as she has
// logged; tapping a day opens it, to see, change or add entries.
import React, { useState } from 'react';
import { useMe, useNav } from '../ui/me';
import { Disclaimer, Row } from '../ui/ui';
import { IHeart, IBack, IChevron } from '../ui/icons';
import { week, smallWins, mondayOf, weekLabel, monthGrid, dayMarks, firstLoggedDay, dayData, type WeekDay } from '../lib/calc';
import { formatDateKey, todayKey, addDays, parseKey, monthName } from '../lib/time';
import { daySummary, dayTitle } from './Day';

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
  const [monthsBack, setMonthsBack] = useState(0);
  if (!me) return null;
  const s = me.settings; const tz = s.timezone; const today = todayKey(tz);
  // as far back as she has logged, and at least 3 months (to add something she forgot)
  const logged = firstLoggedDay(me.all, tz); const floor = addDays(today, -91);
  const first = logged && logged < floor ? logged : floor;
  const setView = (v: View) => { setViewState(v); try { localStorage.setItem(VIEW_KEY, v); } catch { /* */ } };
  const openDay = (key: string) => nav.push({ name: 'day', key });
  const none = !s.track_food && !s.track_water && !s.track_move;

  return (
    <>
      <h1>Your history</h1>
      <div className="seg" role="tablist" aria-label="View" style={{ marginTop: '-.25rem' }}>
        <button role="tab" aria-selected={view === 'week'} className={`seg-opt ${view === 'week' ? 'on' : ''}`} onClick={() => setView('week')}>Week</button>
        <button role="tab" aria-selected={view === 'calendar'} className={`seg-opt ${view === 'calendar' ? 'on' : ''}`} onClick={() => setView('calendar')}>Calendar</button>
      </div>
      {none && <div className="empty small">Nothing is being tracked, so there’s nothing to show. That’s fine.</div>}
      {!none && (view === 'week'
        ? <WeekView weeksBack={weeksBack} setWeeksBack={setWeeksBack} first={first} today={today} onDay={openDay} />
        : <CalendarView monthsBack={monthsBack} setMonthsBack={setMonthsBack} first={first} today={today} onDay={openDay} />)}
      <Disclaimer />
    </>
  );
}

function WeekView({ weeksBack, setWeeksBack, first, today, onDay }: { weeksBack: number; setWeeksBack: (n: number) => void; first: string; today: string; onDay: (k: string) => void }) {
  const me = useMe()!; const s = me.settings; const tz = s.timezone;
  const monday = addDays(mondayOf(today), -7 * weeksBack);
  const days = week(me.all, tz, addDays(monday, 6), today);
  const past = days.filter(d => !d.future);
  const wins = smallWins(past, s, weeksBack === 0 ? 'this week' : 'that week');
  const label = weeksBack === 0 ? 'This week' : weeksBack === 1 ? 'Last week' : weekLabel(monday, parseKey(today).y);
  return <>
    <Stepper label={label} prevOff={monday <= mondayOf(first)} nextOff={weeksBack === 0} onPrev={() => setWeeksBack(weeksBack + 1)} onNext={() => setWeeksBack(weeksBack - 1)} prevLabel="Week before" nextLabel="Week after" />
    {weeksBack > 1 ? null : <p className="muted small" style={{ marginTop: '-.5rem', textAlign: 'center' }}>{weekLabel(monday, parseKey(today).y)} · patterns, not grades</p>}
    {s.track_food && (s.hide_numbers
      ? <Bars title="Food" unit="items" days={days} value={d => d.foods} tone="food" onDay={onDay} />
      : <Bars title="Food" unit="kcal" days={days} value={d => d.kcal} tone="food" onDay={onDay} />)}
    {s.track_water && <Bars title="Water" unit="glasses" days={days} value={d => d.glasses} tone="water" onDay={onDay} />}
    {s.track_move && <Bars title="Movement" unit="minutes" days={days} value={d => d.minutes} tone="move" onDay={onDay} />}
    {wins.map(w => <div key={w} className="win"><IHeart size={18} /><span>{w}</span></div>)}
    <h2>Days</h2>
    <div className="card list">
      {[...past].reverse().map(d => <Row key={d.key} title={dayTitle(d.key, today)} sub={daySummary(dayData(me.all, d.key, tz), s)} onClick={() => onDay(d.key)} right={<IChevron size={18} />} />)}
    </div>
  </>;
}

const WD = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
function CalendarView({ monthsBack, setMonthsBack, first, today, onDay }: { monthsBack: number; setMonthsBack: (n: number) => void; first: string; today: string; onDay: (k: string) => void }) {
  const me = useMe()!; const s = me.settings; const tz = s.timezone;
  const t = parseKey(today); const idx = t.y * 12 + (t.m - 1) - monthsBack;
  const y = Math.floor(idx / 12), m = (idx % 12) + 1;
  const f = parseKey(first);
  const marks = dayMarks(me.all, tz, s);
  const rows = monthGrid(y, m);
  return <>
    <Stepper label={`${monthName(m)}${y !== t.y ? ` ${y}` : ''}`} prevOff={idx <= f.y * 12 + (f.m - 1)} nextOff={monthsBack === 0}
      onPrev={() => setMonthsBack(monthsBack + 1)} onNext={() => setMonthsBack(monthsBack - 1)} prevLabel="Month before" nextLabel="Month after" />
    <div className="card cal" role="grid" aria-label={`${monthName(m)} ${y}`}>
      <div className="cal-row cal-head" role="row">{WD.map(w => <span key={w} role="columnheader">{w}</span>)}</div>
      {rows.map((r, i) => <div key={i} className="cal-row" role="row">{r.map((key, j) => {
        if (!key) return <span key={j} className="cal-cell blank" role="gridcell" />;
        const mk = marks.get(key); const future = key > today;
        return (
          <button key={key} role="gridcell" className={`cal-cell ${key === today ? 'today' : ''}`} disabled={future} onClick={() => onDay(key)}
            aria-label={`${formatDateKey(key)}${mk?.size ? `: ${[...mk].join(', ')} logged` : ''}`}>
            <span>{parseKey(key).d}</span>
            <span className="cal-dots" aria-hidden="true">{(['food', 'water', 'move'] as const).filter(k => mk?.has(k)).map(k => <i key={k} className={`dot-${k}`} />)}</span>
          </button>
        );
      })}</div>)}
    </div>
    <div className="cal-key small muted" aria-hidden="true">
      {s.track_food && <span><i className="dot-food" />Food</span>}{s.track_water && <span><i className="dot-water" />Water</span>}{s.track_move && <span><i className="dot-move" />Movement</span>}
    </div>
    <p className="tiny muted center">Tap a day to see it, change something or add what you forgot.</p>
  </>;
}
