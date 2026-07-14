import { useState } from 'react';
import { useStore } from '../lib/store';
import * as api from '../lib/api';
import { supabase } from '../lib/supabase';
import type { Member } from '../lib/types';
import { gbp, initials, PALETTE } from '../lib/format';
import Sheet from './Sheet';

export default function FamilyView() {
  const { members, payments, refresh } = useStore();
  const [editing, setEditing] = useState<Member | 'new' | null>(null);
  const paidTo = (id: string) => payments.filter(p => p.member_id === id).reduce((s, p) => s + p.amount_pence, 0);

  return (
    <>
      <h2 className="head">Family</h2>
      <p className="sub">Set each person’s hourly rate — that’s what their logged time is worth.</p>

      {members.map(m => (
        <div key={m.id} className="pay-card">
          <div className="pay-top">
            <div className="avatar" style={{ background: m.colour }}>{initials(m.name)}</div>
            <div style={{ flex: 1 }}>
              <div className="pay-name">{m.name}</div>
              <div className="pay-rate">{m.rate_pence ? gbp(m.rate_pence) + '/hr' : 'no rate set'} · paid {gbp(paidTo(m.id))} to date</div>
            </div>
            <button className="btn ghost" style={{ padding: '8px 12px' }} onClick={() => setEditing(m)}>Edit</button>
          </div>
        </div>
      ))}

      <button className="btn ghost block" style={{ marginTop: 12 }} onClick={() => setEditing('new')}>+ Add person</button>

      <button className="signout" onClick={() => supabase.auth.signOut()}>Sign out of this household</button>

      {editing && <PersonSheet member={editing === 'new' ? null : editing} canRemove={members.length > 1} onClose={() => setEditing(null)} onDone={refresh} />}
    </>
  );
}

function PersonSheet({ member, canRemove, onClose, onDone }:
  { member: Member | null; canRemove: boolean; onClose: () => void; onDone: () => void }) {
  const isNew = !member;
  const [name, setName] = useState(member?.name ?? '');
  const [rate, setRate] = useState(member ? (member.rate_pence / 100).toString() : '');
  const [colour, setColour] = useState(member?.colour ?? PALETTE[3]);
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!name.trim()) return;
    setSaving(true);
    const rate_pence = Math.round((parseFloat(rate) || 0) * 100);
    try {
      if (isNew) await api.createMember({ name: name.trim(), colour, rate_pence });
      else await api.updateMember(member!.id, { name: name.trim(), colour, rate_pence });
      await onDone();
      onClose();
    } finally { setSaving(false); }
  }
  async function remove() {
    if (!member) return;
    if (!confirm('Remove this person?')) return;
    await api.deleteMember(member.id);
    await onDone();
    onClose();
  }

  return (
    <Sheet open onClose={onClose}>
      <h3>{isNew ? 'Add person' : 'Edit person'}</h3>
      <label className="f">Name</label>
      <input className="in" autoFocus placeholder="e.g. Jack" value={name} onChange={e => setName(e.target.value)} />
      <label className="f">Hourly rate (£)</label>
      <input className="in" type="number" inputMode="decimal" step="0.25" placeholder="e.g. 5.00" value={rate} onChange={e => setRate(e.target.value)} />
      <label className="f">Colour</label>
      <div className="person-pick">
        {PALETTE.map(c => (
          <button key={c} aria-pressed={colour === c} style={{ width: 34, height: 34, padding: 0 }} onClick={() => setColour(c)}>
            <span className="dot" style={{ width: 20, height: 20, background: c }} />
          </button>
        ))}
      </div>
      <div className="sheet-actions">
        {!isNew && canRemove && <button className="btn ghost" onClick={remove}>Remove</button>}
        <button className="btn primary" disabled={saving} onClick={save}>{isNew ? 'Add' : 'Save'}</button>
      </div>
    </Sheet>
  );
}
