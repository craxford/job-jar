import { useMemo, useState } from 'react';
import { useStore } from '../lib/store';
import type { Range } from '../lib/format';
import { dayLabel, fmtMins, inRange, mondayOf, todayStr, tsDate } from '../lib/format';

export default function InsightsView() {
  const [view, setView] = useState<'dashboard' | 'timeline'>('dashboard');
  return (
    <>
      <h2 className="head">Insights</h2>
      <div className="subtoggle">
        <button className={view === 'dashboard' ? 'on' : ''} onClick={() => setView('dashboard')}>Dashboard</button>
        <button className={view === 'timeline' ? 'on' : ''} onClick={() => setView('timeline')}>Timeline</button>
      </div>
      {view === 'dashboard' ? <Dashboard /> : <Timeline />}
    </>
  );
}

function BarRow({ lab, val, pct, colour }: { lab: string; val: string; pct: number; colour: string }) {
  return (
    <div className="bar-row">
      <span className="lab">{lab}</span>
      <div className="bar-track"><div className="bar-fill" style={{ width: Math.max(2, pct) + '%', background: colour }} /></div>
      <span className="val">{val}</span>
    </div>
  );
}

function Dashboard() {
  const { members, jobs, time } = useStore();
  const [range, setRange] = useState<Range>('week');

  const ents = time.filter(t => inRange(t.entry_date, range));
  const totalMins = ents.reduce((s, t) => s + t.minutes, 0);
  const doneCount = jobs.filter(j => j.status === 'done').length;

  const perP = members
    .map(m => ({ m, mins: ents.filter(t => t.member_id === m.id).reduce((s, t) => s + t.minutes, 0) }))
    .filter(x => x.mins > 0).sort((a, b) => b.mins - a.mins);
  const maxP = Math.max(1, ...perP.map(x => x.mins));

  const byJob = new Map<string, number>();
  ents.forEach(t => byJob.set(t.job_id, (byJob.get(t.job_id) || 0) + t.minutes));
  const topJobs = [...byJob.entries()]
    .map(([jid, m]) => ({ title: jobs.find(j => j.id === jid)?.title ?? '(deleted job)', m }))
    .sort((a, b) => b.m - a.m).slice(0, 5);
  const maxJ = Math.max(1, ...topJobs.map(x => x.m));

  const weeks = useMemo(() => {
    const arr: { mins: number; now: boolean; lab: string }[] = [];
    const thisMon = mondayOf(todayStr());
    for (let i = 5; i >= 0; i--) {
      const start = new Date(thisMon); start.setDate(start.getDate() - i * 7);
      const end = new Date(start); end.setDate(end.getDate() + 7);
      const mins = time.filter(t => {
        const d = new Date(t.entry_date + 'T00:00'); return d >= start && d < end;
      }).reduce((s, t) => s + t.minutes, 0);
      arr.push({ mins, now: i === 0, lab: start.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) });
    }
    return arr;
  }, [time]);
  const maxW = Math.max(1, ...weeks.map(w => w.mins));
  const rl = ({ week: 'this week', month: 'this month', all: 'all time' } as const)[range];

  return (
    <>
      <div className="rangebar">
        {(['week', 'month', 'all'] as Range[]).map(r => (
          <button key={r} aria-pressed={range === r} onClick={() => setRange(r)}>
            {({ week: 'This week', month: 'This month', all: 'All time' } as const)[r]}
          </button>
        ))}
      </div>

      <div className="tiles">
        <div className="tile"><div className="n">{fmtMins(totalMins)}</div><div className="l">Time {rl}</div></div>
        <div className="tile"><div className="n">{doneCount}</div><div className="l">Jobs done (all time)</div></div>
      </div>

      <div className="panel">
        <h4>Time by person · {rl}</h4>
        {perP.length ? perP.map(x => (
          <BarRow key={x.m.id} lab={x.m.name} val={fmtMins(x.mins)} pct={x.mins / maxP * 100} colour={x.m.colour} />
        )) : <div className="mini">No time logged in this period.</div>}
      </div>

      <div className="panel">
        <h4>Last 6 weeks</h4>
        <div className="trend">
          {weeks.map((w, i) => {
            const h = Math.max(3, Math.round(w.mins / maxW * 84));
            return (
              <div key={i} className={'col' + (w.now ? ' now' : '')}>
                <div className="stick" style={{ height: h }}><div className="fillv" style={{ height: '100%' }} /></div>
                <div className="wk">{w.lab}</div>
              </div>
            );
          })}
        </div>
        <div className="mini" style={{ textAlign: 'center', marginTop: 8 }}>Hours logged per week (Mon–Sun) · this week in green</div>
      </div>

      <div className="panel">
        <h4>Top jobs by time · {rl}</h4>
        {topJobs.length ? topJobs.map((x, i) => (
          <BarRow key={i} lab={x.title} val={fmtMins(x.m)} pct={x.m / maxJ * 100} colour="var(--pine)" />
        )) : <div className="mini">Nothing logged yet.</div>}
      </div>
    </>
  );
}

function Timeline() {
  const { jobs, time, memberById } = useStore();

  const byDay = new Map<string, { type: 'time' | 'done'; job?: string; member?: string | null; minutes?: number; note?: string | null; paid?: boolean }[]>();
  time.forEach(t => {
    const arr = byDay.get(t.entry_date) || [];
    arr.push({ type: 'time', job: jobs.find(j => j.id === t.job_id)?.title ?? '(deleted job)', member: t.member_id, minutes: t.minutes, note: t.note, paid: t.paid });
    byDay.set(t.entry_date, arr);
  });
  jobs.filter(j => j.status === 'done' && j.done_at).forEach(j => {
    const d = tsDate(j.done_at!);
    const arr = byDay.get(d) || [];
    arr.push({ type: 'done', job: j.title, member: j.assignee_id });
    byDay.set(d, arr);
  });

  const days = [...byDay.keys()].sort((a, b) => (a < b ? 1 : -1));
  if (!days.length) return <div className="empty"><b>No activity yet</b>Tick jobs off and log time — it’ll appear here as a day-by-day record of what got done.</div>;

  return (
    <>
      {days.map(d => {
        const evts = [...(byDay.get(d) || [])].sort((a, b) => (a.type === 'done' ? 0 : 1) - (b.type === 'done' ? 0 : 1));
        const dayMins = evts.filter(e => e.type === 'time').reduce((s, e) => s + (e.minutes || 0), 0);
        return (
          <div key={d} className="day">
            <div className="day-h"><span className="d">{dayLabel(d)}</span>{dayMins ? <span className="tot">{fmtMins(dayMins)} logged</span> : null}</div>
            <div className="tline">
              {evts.map((e, i) => {
                const p = memberById(e.member ?? null);
                if (e.type === 'done') return (
                  <div key={i} className="tevt done">
                    <div className="tt">✓ {e.job}{p && <span className="pill" style={{ background: p.colour }}>{p.name}</span>}</div>
                    <div className="tm">Completed</div>
                  </div>
                );
                return (
                  <div key={i} className="tevt">
                    <div className="tt">{e.job}{p && <span className="pill" style={{ background: p.colour }}>{p.name}</span>}</div>
                    <div className="tm">{fmtMins(e.minutes || 0)}{e.note ? ' · ' + e.note : ''}{e.paid ? ' · paid' : ''}</div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </>
  );
}
