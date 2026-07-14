import { useStore } from '../lib/store';
import * as api from '../lib/api';
import type { Member } from '../lib/types';
import { fmtMins, gbp, initials, niceDate } from '../lib/format';

export default function PayView() {
  const { members, time, payments, refresh } = useStore();

  const rateOf = (id: string) => members.find(m => m.id === id)?.rate_pence ?? 0;
  const unpaid = (id: string) => time.filter(t => t.member_id === id && !t.paid);
  const owed = (id: string) => unpaid(id).reduce((s, t) => s + Math.round(t.minutes * rateOf(id) / 60), 0);
  const totalOwed = members.reduce((s, m) => s + owed(m.id), 0);

  async function pay(m: Member) {
    const up = unpaid(m.id);
    if (!up.length) return;
    const amount = owed(m.id);
    const mins = up.reduce((s, t) => s + t.minutes, 0);
    if (!confirm(`Pay ${m.name} ${gbp(amount)} for ${fmtMins(mins)} of work?\n\nThis marks that time as paid.`)) return;
    try { await api.payMember(m.id); await refresh(); }
    catch (e: any) { alert(e?.message ?? 'Payment failed'); }
  }
  async function undo(id: string) {
    if (!confirm('Reverse this payment? The time goes back to unpaid.')) return;
    await api.undoPayment(id); await refresh();
  }

  return (
    <>
      <h2 className="head">Pay</h2>
      <p className="sub">{gbp(totalOwed)} owed across the family · <button className="refresh" onClick={refresh}>↻ Refresh</button></p>

      {members.map(m => {
        const up = unpaid(m.id);
        const o = owed(m.id);
        const mins = up.reduce((s, t) => s + t.minutes, 0);
        const hist = payments.filter(p => p.member_id === m.id).slice(0, 4);
        return (
          <div key={m.id} className="pay-card">
            <div className="pay-top">
              <div className="avatar" style={{ background: m.colour }}>{initials(m.name)}</div>
              <div style={{ flex: 1 }}>
                <div className="pay-name">{m.name}</div>
                <div className="pay-rate">{m.rate_pence ? gbp(m.rate_pence) + '/hr' : 'no rate set'}</div>
              </div>
              <div className="owed">
                <div className={'amt' + (o ? '' : ' zero')}>{gbp(o)}</div>
                <small>{up.length ? fmtMins(mins) + ' unpaid' : 'all settled'}</small>
              </div>
            </div>
            <button className="pay-btn" disabled={!o} onClick={() => pay(m)}>
              Pay {m.name} {o ? gbp(o) : ''}
            </button>
            {hist.length > 0 && (
              <div className="ledger">
                {hist.map(h => (
                  <div key={h.id} className="ledger-row">
                    <span>Paid {niceDate(h.pay_date)} · {fmtMins(h.minutes)}</span>
                    <b>{gbp(h.amount_pence)} <button className="link-danger" onClick={() => undo(h.id)}>undo</button></b>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}

      {payments.length > 0 && (
        <p className="mini" style={{ marginTop: 18 }}>
          Paying settles all of a person’s unpaid time in one atomic step, so the same work can’t be paid twice.
        </p>
      )}
    </>
  );
}
