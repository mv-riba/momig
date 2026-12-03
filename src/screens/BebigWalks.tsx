// Settings → Movement → Walks from Bebig. One way: walks she logs in Bebig appear in Momig as pram walks.
import React, { useEffect, useState } from 'react';
import { Page, Field, Row, Note, useToast, useConfirm } from '../ui/ui';
import { useMe } from '../ui/me';
import { PlusBadge, PlusLock, PlusNote } from '../ui/plus';
import { Captcha } from '../ui/Captcha';
import { useStore, myBebigLink } from '../lib/store';
import { connectBebig, disconnectBebig, fetchTrackers, chooseTrackers, importWalks, walkAccess, bebigConfigured, type BebigTracker } from '../lib/bebig';
import { BUNDLE_LINE, lastIncludedDay } from '../lib/plans';
import { config } from '../lib/config';

export function BebigWalksPage({ onBack }: { onBack: () => void }) {
  const me = useMe();
  const link = useStore(s => myBebigLink(s));
  useStore(s => s.momigPlus); // re-check the plan when it changes
  if (!me) return null;
  const tz = me.settings.timezone;
  const acc = walkAccess();
  const until = acc.early_access_until ? lastIncludedDay(acc.early_access_until, tz) : null;
  return (
    <Page title="Walks from Bebig" onBack={onBack}>
      <p className="muted" style={{ marginTop: 0 }}>Walks you log in Bebig appear here as pram walks, so you don’t have to log them twice. Only walks you logged yourself come across, and nothing from Momig goes to Bebig.</p>

      {!bebigConfigured() ? <Note>Walks from Bebig work in the Momig app when you’re signed in online.</Note> : <>
        {acc.by === 'early_access' && <PlusNote>Free during early access{until ? <> until {until}</> : ''}. After that, it comes with Bebig Plus or the Bebig + Momig bundle.</PlusNote>}
        {acc.by === 'bundle' && <PlusNote>Included in your Bebig + Momig bundle.</PlusNote>}
        {acc.by === 'bebig_plus' && <PlusNote>Included in your Bebig Plus.</PlusNote>}
        {!acc.allowed && <PlusLock title={link ? 'Walks from Bebig are paused' : 'Walks from Bebig'}
          text={`${link ? 'New walks come across again with' : 'This comes with'} Bebig Plus, or the Bebig + Momig bundle (${BUNDLE_LINE}). Momig Plus on its own doesn’t include it.${link ? ' Walks already here stay.' : ''}`} />}

        {!link ? <ConnectForm defaultEmail={me.email} />
          : link.needs_sign_in ? <><Note kind="soft">Your Bebig sign-in has ended. Sign in again to keep bringing in walks. Walks already here stay.</Note><ConnectForm defaultEmail={link.email} again /></>
          : <Connected />}
      </>}
    </Page>
  );
}

function ConnectForm({ defaultEmail, again }: { defaultEmail: string; again?: boolean }) {
  const toast = useToast();
  const [email, setEmail] = useState(defaultEmail); const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const siteKey = config.bebig?.turnstileSiteKey || '';
  const [captcha, setCaptcha] = useState<string | null>(null); const [reset, setReset] = useState(0);
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null);
    if (!email.trim() || !pw) return setErr('Enter the email and password you use for Bebig.');
    if (siteKey && !captcha) return setErr('Please complete the security check below.');
    setBusy(true);
    try {
      await connectBebig(email, pw, captcha);
      setPw('');
      const n = await importWalks();
      toast(n ? `Bebig connected · ${n} walk${n === 1 ? '' : 's'} brought in` : 'Bebig connected');
    } catch (e: any) { setErr(e?.message || 'Couldn’t connect to Bebig. Check your connection and try again.'); }
    finally { setBusy(false); if (siteKey) setReset(n => n + 1); }
  };
  return (
    <form className="card" onSubmit={go} style={{ display: 'flex', flexDirection: 'column', gap: '.5rem' }}>
      <h3 style={{ margin: 0 }}>{again ? 'Sign in to Bebig again' : 'Connect Bebig'}</h3>
      <p className="tiny muted" style={{ margin: 0 }}>Your Bebig account, not your Momig one (they can share an email). Momig only reads your walks.</p>
      <Field label="Bebig email"><input type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} /></Field>
      <Field label="Bebig password"><input type="password" autoComplete="current-password" value={pw} onChange={e => setPw(e.target.value)} /></Field>
      {siteKey && <Captcha action="signin" siteKey={siteKey} resetSignal={reset} onToken={setCaptcha} />}
      {err && <div className="alert error" role="alert">{err}</div>}
      <button className="btn primary block" disabled={busy || (!!siteKey && !captcha)}>{busy ? 'Connecting…' : again ? 'Sign in' : 'Connect Bebig'}</button>
    </form>
  );
}

function Connected() {
  const toast = useToast(); const confirm = useConfirm();
  const link = useStore(s => myBebigLink(s))!;
  const [trackers, setTrackers] = useState<BebigTracker[] | null>(null);
  const [loadErr, setLoadErr] = useState(false); const [busy, setBusy] = useState(false);
  useEffect(() => { fetchTrackers().then(setTrackers, () => setLoadErr(true)); }, [link.user_id]);
  const toggle = (id: string, on: boolean) => { chooseTrackers(on ? [...link.tracker_ids, id] : link.tracker_ids.filter(x => x !== id)); importWalks().catch(() => {}); };
  const now = async () => {
    setBusy(true);
    try { const n = await importWalks(); const l = myBebigLink(); toast(l?.last_error ? l.last_error : n ? `${n} walk${n === 1 ? '' : 's'} updated` : 'Up to date'); }
    finally { setBusy(false); }
  };
  const off = async () => {
    if (!(await confirm({ title: 'Disconnect Bebig?', text: 'New walks from Bebig stop coming across to this phone. Walks already here stay.', ok: 'Disconnect' }))) return;
    await disconnectBebig(); toast('Bebig disconnected');
  };
  const last = link.last_import_at ? new Date(link.last_import_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : null;
  return <>
    <div className="card list">
      <Row title={<>Bebig <PlusBadge /></>} sub={`Connected as ${link.email}`} />
      <Row title="Last checked" sub={link.last_error ?? (last ? last : 'Not yet')} right={<button className="link small" disabled={busy} onClick={now}>{busy ? 'Checking…' : 'Check now'}</button>} />
    </div>

    <h2>Which Bebig trackers are walks?</h2>
    <p className="small muted" style={{ marginTop: '-.6rem' }}>Your “How long” trackers in Bebig. Walks you logged before connecting come across too.</p>
    <div className="card list">
      {loadErr ? <Row title="Couldn’t load your Bebig trackers" sub="Check your connection and open this page again." />
        : !trackers ? <Row title="Loading…" />
          : !trackers.length ? <Row title="No “How long” trackers in Bebig yet" sub="In Bebig, add an extra tracker called Walk (How long), then come back here." />
            : trackers.map(t => (
              <label key={t.tracker_id} className="row check-row">
                <span className="row-main"><span className="row-title">{t.name}</span>{t.baby && <span className="row-sub">{t.baby}</span>}</span>
                <input type="checkbox" checked={link.tracker_ids.includes(t.tracker_id)} onChange={e => toggle(t.tracker_id, e.target.checked)} />
              </label>
            ))}
    </div>
    <p className="tiny muted">A walk you already logged in Momig at about the same time isn’t added twice. Change or delete a walk in Bebig and it changes here too. If you remove one here, it stays removed.</p>
    <button className="btn soft block" onClick={off}>Disconnect Bebig</button>
  </>;
}
