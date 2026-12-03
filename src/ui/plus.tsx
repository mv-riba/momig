// Plus UI, the same language as Bebig's (src/ui/plus.tsx there):
//  • PlusBadge — the crown "Plus" pill next to the name of every paid feature, shown whether or not she has the plan
//    (during early access too), so it's always clear what will need it.
//  • PlusLock  — replaces a paid feature when she doesn't have the plan: what it does, what unlocks it, a PlusLink.
//  • PlusNote  — one line about a plan (e.g. "free during early access until 31 December"), with a badge.
//  • PlusLink  — the one way to read about the plans.
// The crown (ICrown) and the honey colour (--plus) mean a paid plan. Rules live in lib/plans.ts.
import React from 'react';
import { ICrown } from './icons';

export function PlusBadge() { return <span className="badge plus-badge"><ICrown size={11} /> Plus</span>; }

/** The one link to the plans (Bebig Plus and the Bebig + Momig bundle). Opens the Momig page on mvriba.com. */
export function PlusLink({ label = 'See Bebig Plus and the bundle' }: { label?: string }) {
  return <a className="link plus-link" href="https://momig.mvriba.com/" target="_blank" rel="noopener"><ICrown size={15} /> {label}</a>;
}

export function PlusNote({ children, link = false }: { children: React.ReactNode; link?: boolean }) {
  return <div className="plus-note muted small"><PlusBadge /><span>{children}{link && <> <PlusLink /></>}</span></div>;
}

export function PlusLock({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return (
    <div className="card plus-lock">
      <header><ICrown className="plus-ic" /><h3>{title}</h3><PlusBadge /></header>
      <p>{text}</p>
      {children}
      <PlusLink />
    </div>
  );
}
