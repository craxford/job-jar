# Job Jar

Family jobs, time tracking and pocket-money payments. React + Vite front end, Supabase (Postgres + Auth + Storage) back end, deploys to Vercel.

- **One login per household.** You sign in with email; family members are profiles you switch between on each device.
- **Payment integrity is enforced in the database.** A `pay_member` SQL function settles a person's unpaid time in a single transaction, so the same work can never be paid twice.
- **Row-level security** scopes every row to your household (`household_id = auth.uid()`).
- **Private photo storage** with per-household access and signed URLs.
- **Live sync** across phones via Supabase Realtime.

---

## Deploy in ~15 minutes

### 1. Supabase
1. Create a project at supabase.com.
2. **SQL Editor → New query →** paste the entire contents of `supabase/schema.sql` and **Run**. This creates the tables, RLS policies, the atomic pay functions, the private `job-photos` bucket, and enables realtime.
3. **Authentication → Providers → Email:** ensure Email is enabled (magic link is on by default).
4. **Authentication → URL Configuration:** set **Site URL** to your Vercel URL (e.g. `https://job-jar.vercel.app`) and add `http://localhost:5173` plus your Vercel URL under **Redirect URLs**.
5. **Project Settings → API:** copy the **Project URL** and the **anon public** key.

> Supabase's built-in email is rate-limited (a handful per hour) — fine for a family. For heavier use, set a custom SMTP under Authentication → Emails.

### 2. Run locally (optional)
```bash
cp .env.example .env      # then paste your URL + anon key
npm install
npm run dev               # http://localhost:5173
```

### 3. Vercel
1. Push this folder to a GitHub repo.
2. In Vercel: **Add New → Project →** import the repo. Framework preset **Vite** is detected automatically (build `npm run build`, output `dist`).
3. **Environment Variables** — add both:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. **Deploy.** Once live, make sure the deployed URL matches the Site URL / Redirect URL you set in Supabase (step 1.4).

### 4. First run
Sign in with your email → tap the link. Job Jar seeds **Mum** and **Dad** automatically; open the **Family** tab to rename them, set hourly rates, and add the kids.

---

## Project layout
```
supabase/schema.sql        DB schema, RLS, pay_member/undo_payment, storage, realtime
src/lib/supabase.ts        client
src/lib/api.ts             all reads/writes + atomic pay RPCs + photo upload/signed URLs
src/lib/store.tsx          household state + live realtime sync + current member
src/lib/format.ts          money/date/priority/plan-sort helpers
src/components/            Auth, Jobs, Insights, Pay, Family (+ Sheet)
```

## Notes / next steps
- **Per-person logins:** currently one household login. To give each person their own account with an audit trail, add Supabase invites and a `household_members` join table — the RLS pattern extends cleanly.
- **Custom domain:** add it in Vercel, then update Supabase Site URL / Redirect URLs to match.
- `npm run typecheck` runs a strict TypeScript pass; `npm run build` produces the deployable `dist/`.
