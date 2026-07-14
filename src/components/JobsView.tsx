import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../lib/store';
import * as api from '../lib/api';
import type { Job, Priority, Slot, Status, TimeEntry } from '../lib/types';
import { dueInfo, fmtMins, niceDate, planSort, todayStr } from '../lib/format';
import Sheet from './Sheet';

type Filter = 'open' | 'mine' | 'done' | 'all';

export default function JobsView() {
  const { jobs, time, meId, memberById, refresh } = useStore();
  const [filter, setFilter] = useState<Filter>('open');
  const [editing, setEditing] = useState<Job | 'new' | null>(null);

  const jobMinutes = (jid: string) => time.filter(t => t.job_id === jid).reduce((s, t) => s + t.minutes, 0);

  const counts = {
    open: jobs.filter(j => j.status !== 'done').length,
    mine: jobs.filter(j => j.assignee_id === meId && j.status !== 'done').length,
    done: jobs.filter(j => j.status === 'done').length,
    all: jobs.length,
  };

  let list = [...jobs];
  if (filter === 'open') list = list.filter(j => j.status !== 'done');
  else if (filter === 'mine') list = list.filter(j => j.assignee_id === meId && j.status !== 'done');
  else if (filter === 'done') list = list.filter(j => j.status === 'done');
  list.sort(filter === 'done'
    ? (a, b) => (b.done_at || b.created_at) < (a.done_at || a.created_at) ? -1 : 1
    : planSort);

  const overdue = jobs.filter(j => j.status !== 'done' && dueInfo(j)?.cls === 'over').length;

  async function toggle(j: Job) { await api.setDone(j, j.status !== 'done'); refresh(); }

  return (
    <>
      <h2 className="head">Jobs</h2>
      <p className="sub">
        {counts.open} to do{overdue ? <> · <span style={{ color: 'var(--clay)', fontWeight: 600 }}>{overdue} overdue</span></> : null}
        {' · '}<button className="refresh" onClick={refresh}>↻ Refresh</button>
      </p>
      <div className="chips">
        {(['open', 'mine', 'done', 'all'] as Filter[]).map(k => (
          <button key={k} className="chip" aria-pressed={filter === k} onClick={() => setFilter(k)}>
            {({ open: 'To do', mine: 'Mine', done: 'Done', all: 'All' } as const)[k]} {counts[k]}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <div className="empty"><b>Nothing here yet</b>Tap + to add the first job. Anyone in the family can add, tweak or tick things off.</div>
      ) : list.map(j => {
        const p = memberById(j.assignee_id);
        const done = j.status === 'done';
        const mins = jobMinutes(j.id);
        const due = dueInfo(j);
        return (
          <div key={j.id} className={'card' + (j.priority === 'high' && !done ? ' prio-high' : '')}>
            <div className={'job' + (done ? ' done' : '')}>
              <button className={'tick' + (done ? ' on' : '')} aria-label="Mark done" onClick={() => toggle(j)}>
                <svg viewBox="0 0 24 24"><path d="M4 12l5 5L20 6" /></svg>
              </button>
              <div className="job-main" onClick={() => setEditing(j)}>
                <div className="job-title">{j.title}</div>
                <div className="job-meta">
                  {j.priority === 'high' && !done && <span className="flag high">⚑ Priority</span>}
                  {j.priority === 'low' && !done && <span className="flag low">Low</span>}
                  {due && <span className={'badge due ' + due.cls}>{due.txt}</span>}
                  {p ? <span className="badge person" style={{ background: p.colour }}><span className="dot" />{p.name}</span>
                     : <span className="badge state">Unassigned</span>}
                  {!done && j.status === 'doing' && <span className="badge state doing">In progress</span>}
                  {mins > 0 && <span className="badge time">⏱ {fmtMins(mins)}</span>}
                </div>
              </div>
            </div>
          </div>
        );
      })}

      <button className="fab" aria-label="Add a job" onClick={() => setEditing('new')}>+</button>

      {editing && (
        <JobSheet job={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
      )}
    </>
  );
}

// ---------------- Job editor ----------------
function JobSheet({ job, onClose }: { job: Job | null; onClose: () => void }) {
  const { members, time, meId, memberById, refresh } = useStore();
  const isNew = !job;
  const [title, setTitle] = useState(job?.title ?? '');
  const [notes, setNotes] = useState(job?.notes ?? '');
  const [assignee, setAssignee] = useState<string | null>(job?.assignee_id ?? meId);
  const [status, setStatus] = useState<Status>(job?.status ?? 'todo');
  const [priority, setPriority] = useState<Priority>(job?.priority ?? 'normal');
  const [due, setDue] = useState<string>(job?.due_date ?? '');
  const [logging, setLogging] = useState(false);
  const [saving, setSaving] = useState(false);

  const entries = job ? time.filter(t => t.job_id === job.id) : [];
  const jobMins = entries.reduce((s, t) => s + t.minutes, 0);

  async function save() {
    if (!title.trim()) return;
    setSaving(true);
    const payload = { title: title.trim(), notes, assignee_id: assignee, status, priority, due_date: due || null };
    try {
      if (isNew) await api.createJob(payload);
      else await api.updateJob(job!.id, { ...payload, done_at: status === 'done' ? (job!.done_at ?? new Date().toISOString()) : null });
      await refresh();
      onClose();
    } finally { setSaving(false); }
  }
  async function remove() {
    if (!job) return;
    if (!confirm('Delete this job and its time log?')) return;
    await api.deleteJob(job.id);
    await refresh();
    onClose();
  }

  return (
    <Sheet open onClose={onClose}>
      <h3>{isNew ? 'New job' : 'Job'}</h3>

      <label className="f">What needs doing</label>
      <input className="in" autoFocus={isNew} placeholder="e.g. Mow the back lawn" value={title} onChange={e => setTitle(e.target.value)} />

      <label className="f">Notes (optional)</label>
      <textarea className="in" placeholder="Anything worth knowing" value={notes} onChange={e => setNotes(e.target.value)} />

      <label className="f">Assigned to</label>
      <div className="person-pick">
        <button aria-pressed={!assignee} onClick={() => setAssignee(null)}>Anyone</button>
        {members.map(m => (
          <button key={m.id} aria-pressed={assignee === m.id} onClick={() => setAssignee(m.id)}>
            <span className="dot" style={{ background: m.colour }} />{m.name}
          </button>
        ))}
      </div>

      <label className="f">Status</label>
      <div className="seg">
        {(['todo', 'doing', 'done'] as Status[]).map(s => (
          <button key={s} aria-pressed={status === s} onClick={() => setStatus(s)}>
            {({ todo: 'To do', doing: 'In progress', done: 'Done' } as const)[s]}
          </button>
        ))}
      </div>

      <label className="f">Priority</label>
      <div className="seg">
        {(['low', 'normal', 'high'] as Priority[]).map(p => (
          <button key={p} aria-pressed={priority === p} onClick={() => setPriority(p)}>
            {({ low: 'Low', normal: 'Normal', high: 'High' } as const)[p]}
          </button>
        ))}
      </div>

      <label className="f">Target date (optional)</label>
      <div className="row2">
        <input className="in" type="date" value={due} onChange={e => setDue(e.target.value)} />
        <button className="btn ghost" style={{ flex: '0 0 auto' }} onClick={() => setDue('')}>Clear</button>
      </div>

      {!isNew && (
        <>
          <label className="f">Before &amp; after</label>
          <div className="photo-pair">
            <PhotoSlot job={job!} slot="before" />
            <PhotoSlot job={job!} slot="after" />
          </div>

          <label className="f" style={{ marginTop: 22 }}>Time log</label>
          <div className="card" style={{ margin: 0, padding: '6px 14px' }}>
            {entries.length === 0
              ? <div className="mini" style={{ padding: '10px 0' }}>No time logged yet.</div>
              : [...entries].sort((a, b) => a.entry_date < b.entry_date ? 1 : -1).map(t => (
                <TimeRow key={t.id} t={t} name={memberById(t.member_id)?.name ?? '—'} onDel={async () => { await api.deleteTime(t.id); refresh(); }} />
              ))}
          </div>
          <button className="btn ghost block" style={{ marginTop: 10 }} onClick={() => setLogging(true)}>+ Log time</button>
          <div className="totrow"><span>Total on this job</span><b>{fmtMins(jobMins)}</b></div>
        </>
      )}

      <div className="sheet-actions">
        {!isNew && <button className="btn ghost" onClick={remove}>Delete</button>}
        <button className="btn primary" disabled={saving} onClick={save}>{isNew ? 'Add job' : 'Save'}</button>
      </div>

      {logging && job && <TimeSheet job={job} onClose={() => setLogging(false)} />}
    </Sheet>
  );
}

function TimeRow({ t, name, onDel }: { t: TimeEntry; name: string; onDel: () => void }) {
  return (
    <div className="tl">
      <div>
        <div className="who">{name}{t.paid && <span className="paidtag">paid</span>}</div>
        <div className="when">{niceDate(t.entry_date)}{t.note ? ' · ' + t.note : ''}</div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span className="mins">{fmtMins(t.minutes)}</span>
        {!t.paid && <button className="link-danger" onClick={onDel}>✕</button>}
      </div>
    </div>
  );
}

// ---------------- Time logging ----------------
function TimeSheet({ job, onClose }: { job: Job; onClose: () => void }) {
  const { members, meId, refresh } = useStore();
  const [who, setWho] = useState<string | null>(meId);
  const [date, setDate] = useState(todayStr());
  const [mins, setMins] = useState('30');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    try {
      await api.addTime({ job_id: job.id, member_id: who, minutes: Math.max(1, parseInt(mins) || 0), entry_date: date, note });
      if (job.status === 'todo') await api.updateJob(job.id, { status: 'doing' });
      await refresh();
      onClose();
    } finally { setSaving(false); }
  }

  return (
    <Sheet open onClose={onClose}>
      <h3>Log time</h3>
      <label className="f">Who did the work</label>
      <div className="person-pick">
        {members.map(m => (
          <button key={m.id} aria-pressed={who === m.id} onClick={() => setWho(m.id)}>
            <span className="dot" style={{ background: m.colour }} />{m.name}
          </button>
        ))}
      </div>
      <div className="row2">
        <div><label className="f">Date done</label><input className="in" type="date" max={todayStr()} value={date} onChange={e => setDate(e.target.value)} /></div>
        <div><label className="f">Minutes</label><input className="in" type="number" min={1} inputMode="numeric" value={mins} onChange={e => setMins(e.target.value)} /></div>
      </div>
      <label className="f">Note (optional)</label>
      <input className="in" placeholder="e.g. front and back" value={note} onChange={e => setNote(e.target.value)} />
      <div className="sheet-actions">
        <button className="btn ghost" onClick={onClose}>Back</button>
        <button className="btn clay" disabled={saving} onClick={save}>Add time</button>
      </div>
    </Sheet>
  );
}

// ---------------- Photo slot ----------------
function PhotoSlot({ job, slot }: { job: Job; slot: Slot }) {
  const { refresh } = useStore();
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const has = slot === 'before' ? job.has_before : job.has_after;

  useEffect(() => {
    let ok = true;
    if (has) api.signedUrl(job.id, slot).then(u => ok && setUrl(u));
    return () => { ok = false; };
  }, [job.id, slot, has]);

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const u = await api.uploadPhoto(job.id, slot, file);
      setUrl(u);
      await refresh();
    } finally { setBusy(false); }
  }

  return (
    <label className="photo-slot">
      <span className="cap">{slot}</span>
      {url ? <img src={url} alt={slot} /> : <span>{busy ? 'Uploading…' : `+ add ${slot}`}</span>}
      <input ref={inputRef} type="file" accept="image/*" onChange={pick} />
    </label>
  );
}
