// Plus UI, the same language as Bebig's (src/ui/plus.tsx there):
//  • PlusBadge — the crown "Plus" pill next to the name of every paid feature, shown whether or not she has the plan
//    (during early access too), so it's always clear what will need it.
//  • PlusLock  — replaces a paid feature when she doesn't have the plan: what it does and what unlocks it.
//  • PlusNote  — one line about a plan (e.g. "free during early access until 31 December"), with a badge.
// No prices and no links to buy anywhere in the app: Google Play restricts leading users to payment outside Play Billing.
// The crown (ICrown) and the honey colour (--plus) mean a paid plan. Rules live in lib/plans.ts.
import React from 'react';
import { ICrown } from './icons';

export function PlusBadge() { return <span className="badge plus-badge"><ICrown size={11} /> Plus</span>; }

export function PlusNote({ children }: { children: React.ReactNode }) {
  return <div className="plus-note muted small"><PlusBadge /><span>{children}</span></div>;
}

export function PlusLock({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return (
    <div className="card plus-lock">
      <header><ICrown className="plus-ic" /><h3>{title}</h3><PlusBadge /></header>
      <p>{text}</p>
      {children}
    </div>
  );
}
