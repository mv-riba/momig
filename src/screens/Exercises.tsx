// Gentle exercises (part of Movement): Today's gentle moment, the library, and one routine with an optional timer.
import React, { useEffect, useRef, useState } from 'react';
import { useMe, useNav } from '../ui/me';
import { Page, Note, Chip, Row, useToast } from '../ui/ui';
import { IMove, IHeart, IChevron } from '../ui/icons';
import { ROUTINES, FAMILIES, LEVEL_LABEL, routineById, type Routine } from '../lib/routines';
import { currentLevel, dailyPick, offerUp } from '../lib/gentle';
import { dayData } from '../lib/calc';
import { todayKey } from '../lib/time';
import { addEntry, updateEntry, updateSettings, nowIso, useStore, gentleDay, setGentleDay } from '../lib/store';
import type { Feel } from '../lib/types';

export const FEELS: { value: Feel; label: string }[] = [
  { value: 'too_much', label: 'Too much' }, { value: 'just_right', label: 'Just right' }, { value: 'more', label: 'Could do a bit more' },
];
const meta = (r: Routine) => `${r.minutes} min · ${LEVEL_LABEL[r.level]}`;

/** The card on Today. Shown only while Movement is on. "Not today" hides it until tomorrow, with no streak to lose. */
export function GentleCard() {
  const me = useMe(); const nav = useNav();
  const key = me ? todayKey(me.settings.timezone) : '';
  const g = useStore(s => gentleDay(key, s));
  if (!me || g.hidden) return null;
  const move = me.all.move;
  const pick = dailyPick(key, currentLevel(move), g.offset);
  const up = offerUp(move, me.settings.offer_more, key);
  const doneToday = dayData(me.all, key, me.settings.timezone).move.some(m => m.kind === 'gentle');
  const another = () => setGentleDay(key, { offset: g.offset + 1 });
  return (
    <div className="card gentle">
      <div className="sec-head" style={{ margin: 0 }}>
        <h2>Today’s gentle moment</h2>
        <button className="link small" onClick={() => nav.push({ name: 'exercises' })}>All<IChevron size={16} /></button>
      </div>
      {doneToday && <Note kind="ok" icon={<IHeart size={18} />}>You took a gentle moment today. That’s plenty. Another one only if you feel like it.</Note>}
      <button className="gentle-pick" onClick={() => nav.push({ name: 'routine', id: pick.id })}>
        <span className="row-ic ic-move"><IMove size={20} /></span>
        <span className="row-main"><span className="row-title">{pick.title}</span><span className="row-sub">{meta(pick)}</span><span className="small">{pick.about}</span></span>
      </button>
      <div className="btn-row" style={{ marginTop: 0 }}>
        <button className="btn primary small" onClick={() => nav.push({ name: 'routine', id: pick.id })}>Start</button>
        <button className="btn soft small" onClick={another}>Another one</button>
      </div>
      {up && up.id !== pick.id && (
        <p className="small" style={{ margin: 0 }}>You said the last one felt easy. If you’d like, try <button className="link small" style={{ minHeight: 0, padding: 0 }} onClick={() => nav.push({ name: 'routine', id: up.id })}>{up.title}</button> ({LEVEL_LABEL[up.level].toLowerCase()}). Or stay as you are.</p>
      )}
      {!doneToday && <button className="link small" style={{ alignSelf: 'center' }} onClick={() => setGentleDay(key, { hidden: true })}>Not today</button>}
    </div>
  );
}

/** The library, grouped by kind. Picking a routine at any level is her choice to make. */
export function ExerciseLibrary({ onBack }: { onBack: () => void }) {
  const nav = useNav();
  return (
    <Page title="Gentle exercises" onBack={onBack}>
      <p className="muted small" style={{ margin: 0 }}>Short routines for the weeks and months after birth. Start very gently and go at your own pace. On some days, rest is the right choice.</p>
      <Note>General guidance, not medical advice. Check with your midwife or doctor before starting exercise after giving birth, especially after a caesarean or a difficult birth.</Note>
      {FAMILIES.map(f => (
        <section key={f.id}>
          <h2 className="day-head">{f.label}</h2>
          <div className="card list">
            {ROUTINES.filter(r => r.family === f.id).map(r => (
              <Row key={r.id} title={r.title} sub={meta(r)} onClick={() => nav.push({ name: 'routine', id: r.id })} right={<IChevron size={18} />} />
            ))}
          </div>
        </section>
      ))}
    </Page>
  );
}

/** One routine: the one-time safety notice, the steps, an optional timer, then "How did that feel?" (optional). */
export function RoutinePage({ id, onBack }: { id: string; onBack: () => void }) {
  const me = useMe(); const toast = useToast();
  const r = routineById(id);
  const [entryId, setEntryId] = useState<string | null>(null);
  if (!me || !r) return <Page title="Gentle exercise" onBack={onBack}><p className="muted">This routine isn’t available any more.</p></Page>;
  const s = me.settings;

  if (!s.exercise_notice_at) return (
    <Page title="Before you start" onBack={onBack}>
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '.6rem' }}>
        <h2>Go gently</h2>
        <p style={{ margin: 0 }}>These routines are general guidance, not medical advice.</p>
        <ul className="notice-list">
          <li>Check with your midwife or doctor before you start exercising after giving birth, especially after a caesarean or a difficult birth.</li>
          <li>Stop if anything hurts.</li>
          <li>If you notice pain, bleeding, or anything that doesn’t feel right, talk to a midwife, doctor or physio.</li>
        </ul>
      </div>
      <button className="btn primary block" onClick={() => updateSettings({ exercise_notice_at: nowIso() })}>I understand</button>
      <button className="link small" style={{ alignSelf: 'center' }} onClick={onBack}>Not now</button>
    </Page>
  );

  if (entryId) return (
    <Page title="Nicely done" onBack={onBack}>
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '.75rem' }}>
        <h2>How did that feel?</h2>
        <p className="small muted" style={{ margin: 0 }}>Optional. It helps Momig suggest something that suits you.</p>
        <div className="chips">{FEELS.map(f => <Chip key={f.value} onClick={() => { updateEntry('move', entryId, { feel: f.value }); onBack(); }}>{f.label}</Chip>)}</div>
      </div>
      <button className="link small" style={{ alignSelf: 'center' }} onClick={onBack}>Skip</button>
    </Page>
  );

  const done = () => {
    const nid = addEntry('move', { kind: 'gentle', minutes: r.minutes, at: nowIso(), routine_id: r.id, level: r.level, feel: null });
    toast('Gentle exercise logged'); setEntryId(nid);
  };
  return (
    <Page title={r.title} onBack={onBack}>
      <p className="muted small" style={{ margin: 0 }}>{meta(r)}</p>
      <p style={{ margin: 0 }}>{r.about}</p>
      <ol className="steps card">{r.steps.map((t, i) => <li key={i}>{t}</li>)}</ol>
      {r.note && <Note>{r.note}</Note>}
      <Timer minutes={r.minutes} />
      <button className="btn primary block" onClick={done}>I’m done</button>
      <p className="tiny muted center" style={{ margin: 0 }}>Stop if anything hurts. General guidance, not medical advice.</p>
    </Page>
  );
}

/** Optional countdown. Nothing happens at zero apart from a quiet message: finishing is up to her. */
function Timer({ minutes }: { minutes: number }) {
  const total = minutes * 60;
  const [left, setLeft] = useState(total); const [running, setRunning] = useState(false);
  const tick = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!running) return;
    const end = Date.now() + left * 1000;
    tick.current = window.setInterval(() => {
      const l = Math.max(0, Math.round((end - Date.now()) / 1000)); setLeft(l);
      if (!l) { setRunning(false); }
    }, 250);
    return () => window.clearInterval(tick.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);
  const mm = Math.floor(left / 60), ss = String(left % 60).padStart(2, '0');
  return (
    <div className="card timer">
      <span className="timer-t" aria-live="polite" aria-label={`${mm} minutes ${ss} seconds left`}>{mm}:{ss}</span>
      {left === 0 ? <span className="small muted">Time’s up. Finish whenever you’re ready.</span> : (
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn soft small" onClick={() => setRunning(!running)}>{running ? 'Pause' : left < total ? 'Resume' : 'Start timer'}</button>
          {left < total && !running && <button className="btn soft small" onClick={() => setLeft(total)}>Reset</button>}
        </div>
      )}
    </div>
  );
}
