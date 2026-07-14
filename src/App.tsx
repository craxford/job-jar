import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './lib/supabase';
import { StoreProvider, useStore } from './lib/store';
import { createMember } from './lib/api';
import { PALETTE } from './lib/format';
import Auth from './components/Auth';
import JobsView from './components/JobsView';
import InsightsView from './components/InsightsView';
import PayView from './components/PayView';
import FamilyView from './components/FamilyView';

type Tab = 'jobs' | 'insights' | 'pay' | 'family';

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  if (!ready) return <div className="boot">Loading…</div>;
  if (!session) return <Auth />;

  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}

function Shell() {
  const { members, loading, error, meId, setMeId, memberById, refresh } = useStore();
  const [tab, setTab] = useState<Tab>('jobs');
  const [seeding, setSeeding] = useState(false);

  // First run for a brand-new household: seed a couple of members.
  useEffect(() => {
    if (loading || seeding || members.length > 0) return;
    setSeeding(true);
    (async () => {
      await createMember({ name: 'Mum', colour: PALETTE[1], rate_pence: 0 });
      await createMember({ name: 'Dad', colour: PALETTE[2], rate_pence: 0 });
      await refresh();
      setSeeding(false);
    })().catch(() => setSeeding(false));
  }, [loading, seeding, members.length, refresh]);

  const me = memberById(meId);

  return (
    <>
      <header className="top">
        <div className="top-in">
          <div className="brand">
            <span className="jar" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <rect x="7" y="3.5" width="10" height="2.4" rx="1.2" />
                <path d="M7.5 6.2h9l-.7 2.1a5 5 0 0 1 1.7 3.8v6.4a2 2 0 0 1-2 2H8.5a2 2 0 0 1-2-2v-6.4a5 5 0 0 1 1.7-3.8z" />
                <circle cx="12" cy="14.5" r="2.1" className="coin" />
              </svg>
            </span>
            <span className="word">Job Jar<small>{error ? 'Offline' : loading ? 'Loading…' : 'Live'}</small></span>
          </div>
          <div className="whoami">
            <span className="dot" style={{ background: me?.colour ?? '#ccc' }} />
            <select aria-label="Who are you?" value={meId ?? ''} onChange={e => setMeId(e.target.value)}>
              {members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
        </div>
      </header>

      <main className="wrap">
        {error && <div className="banner">Couldn’t reach the server — {error}. <button className="refresh" onClick={refresh}>Retry</button></div>}
        {tab === 'jobs' && <JobsView />}
        {tab === 'insights' && <InsightsView />}
        {tab === 'pay' && <PayView />}
        {tab === 'family' && <FamilyView />}
      </main>

      <nav className="tabs">
        <div className="tabs-in">
          <TabBtn on={tab === 'jobs'} onClick={() => setTab('jobs')} label="Jobs"
            d={<><path d="M9 11l3 3 8-8" /><path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9" /></>} />
          <TabBtn on={tab === 'insights'} onClick={() => setTab('insights')} label="Insights"
            d={<path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />} />
          <TabBtn on={tab === 'pay'} onClick={() => setTab('pay')} label="Pay"
            d={<><circle cx="12" cy="12" r="9" /><path d="M14.5 9a2.5 2 0 0 0-2.5-1.5c-1.4 0-2.5.7-2.5 1.8s1 1.5 2.5 1.9 2.5.8 2.5 1.9-1.1 1.8-2.5 1.8A2.5 2 0 0 1 9.5 15" /><path d="M12 6v1M12 17v1" /></>} />
          <TabBtn on={tab === 'family'} onClick={() => setTab('family')} label="Family"
            d={<><circle cx="9" cy="8" r="3.2" /><path d="M3.5 19a5.5 5.5 0 0 1 11 0" /><circle cx="17" cy="9" r="2.6" /><path d="M15 19a4.5 4.5 0 0 1 6.5-4" /></>} />
        </div>
      </nav>
    </>
  );
}

function TabBtn({ on, onClick, label, d }: { on: boolean; onClick: () => void; label: string; d: React.ReactNode }) {
  return (
    <button className={'tab' + (on ? ' on' : '')} onClick={onClick}>
      <svg viewBox="0 0 24 24">{d}</svg>{label}
    </button>
  );
}
