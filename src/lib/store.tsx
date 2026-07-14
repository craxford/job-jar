import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { supabase } from './supabase';
import { fetchAll } from './api';
import type { Job, Member, Payment, TimeEntry } from './types';

interface Store {
  members: Member[];
  jobs: Job[];
  time: TimeEntry[];
  payments: Payment[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  meId: string | null;
  setMeId: (id: string) => void;
  memberById: (id: string | null) => Member | undefined;
}

const Ctx = createContext<Store | null>(null);
export const useStore = () => {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside provider');
  return s;
};

export function StoreProvider({ children }: { children: ReactNode }) {
  const [members, setMembers] = useState<Member[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [time, setTime] = useState<TimeEntry[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [meId, setMeIdState] = useState<string | null>(() => localStorage.getItem('jobjar.me'));
  const debounce = useRef<number | undefined>(undefined);

  const refresh = useCallback(async () => {
    try {
      const d = await fetchAll();
      setMembers(d.members); setJobs(d.jobs); setTime(d.time); setPayments(d.payments);
      setError(null);
      setMeIdState(prev => {
        if (prev && d.members.some(m => m.id === prev)) return prev;
        return d.members[0]?.id ?? null;
      });
    } catch (e: any) {
      setError(e?.message ?? 'Could not load data');
    } finally {
      setLoading(false);
    }
  }, []);

  const setMeId = useCallback((id: string) => {
    localStorage.setItem('jobjar.me', id);
    setMeIdState(id);
  }, []);

  useEffect(() => {
    refresh();
    // Live updates: any change to the household's rows re-pulls (debounced).
    const bump = () => {
      window.clearTimeout(debounce.current);
      debounce.current = window.setTimeout(refresh, 250);
    };
    const ch = supabase
      .channel('household')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'members' }, bump)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'jobs' }, bump)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'time_entries' }, bump)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payments' }, bump)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [refresh]);

  const memberById = useCallback(
    (id: string | null) => members.find(m => m.id === id),
    [members],
  );

  return (
    <Ctx.Provider value={{ members, jobs, time, payments, loading, error, refresh, meId, setMeId, memberById }}>
      {children}
    </Ctx.Provider>
  );
}
