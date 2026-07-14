import { useState } from 'react';
import { supabase } from '../lib/supabase';

export default function Auth() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function send() {
    if (!email.trim()) return;
    setBusy(true); setErr(null);
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin },
    });
    setBusy(false);
    if (error) setErr(error.message);
    else setSent(true);
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="auth-jar" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <rect x="7" y="3.5" width="10" height="2.4" rx="1.2" />
            <path d="M7.5 6.2h9l-.7 2.1a5 5 0 0 1 1.7 3.8v6.4a2 2 0 0 1-2 2H8.5a2 2 0 0 1-2-2v-6.4a5 5 0 0 1 1.7-3.8z" />
            <circle cx="12" cy="14.5" r="2.1" className="coin" />
          </svg>
        </div>
        <h1>Job Jar</h1>
        {sent ? (
          <p className="auth-msg">Check your email — tap the link to sign in. You can close this tab.</p>
        ) : (
          <>
            <p className="auth-msg">One login for the whole household. Enter your email and we’ll send a sign-in link.</p>
            <input
              className="in"
              type="email"
              inputMode="email"
              placeholder="you@example.com"
              value={email}
              onChange={e => setEmail(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && send()}
            />
            {err && <p className="auth-err">{err}</p>}
            <button className="btn primary block" disabled={busy} onClick={send}>
              {busy ? 'Sending…' : 'Send sign-in link'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
