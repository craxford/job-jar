import { supabase } from './supabase';
import type { Job, Member, Payment, TimeEntry, Slot } from './types';

/** Load everything for the signed-in household in parallel. */
export async function fetchAll() {
  const [members, jobs, time, payments] = await Promise.all([
    supabase.from('members').select('*').order('created_at'),
    supabase.from('jobs').select('*').order('created_at', { ascending: false }),
    supabase.from('time_entries').select('*').order('entry_date', { ascending: false }),
    supabase.from('payments').select('*').order('created_at', { ascending: false }),
  ]);
  const err = members.error || jobs.error || time.error || payments.error;
  if (err) throw err;
  return {
    members: (members.data || []) as Member[],
    jobs: (jobs.data || []) as Job[],
    time: (time.data || []) as TimeEntry[],
    payments: (payments.data || []) as Payment[],
  };
}

// ---------- members ----------
export async function createMember(m: Pick<Member, 'name' | 'colour' | 'rate_pence'>) {
  const { data, error } = await supabase.from('members').insert(m).select().single();
  if (error) throw error;
  return data as Member;
}
export async function updateMember(id: string, patch: Partial<Member>) {
  const { data, error } = await supabase.from('members').update(patch).eq('id', id).select().single();
  if (error) throw error;
  return data as Member;
}
export async function deleteMember(id: string) {
  const { error } = await supabase.from('members').delete().eq('id', id);
  if (error) throw error;
}

// ---------- jobs ----------
export type JobInput = Pick<Job, 'title' | 'notes' | 'assignee_id' | 'status' | 'priority' | 'due_date'>;
export async function createJob(j: JobInput) {
  const done_at = j.status === 'done' ? new Date().toISOString() : null;
  const { data, error } = await supabase.from('jobs').insert({ ...j, done_at }).select().single();
  if (error) throw error;
  return data as Job;
}
export async function updateJob(id: string, patch: Partial<Job>) {
  const { data, error } = await supabase.from('jobs').update(patch).eq('id', id).select().single();
  if (error) throw error;
  return data as Job;
}
export async function deleteJob(id: string) {
  const { error } = await supabase.from('jobs').delete().eq('id', id);
  if (error) throw error;
}
export async function setDone(job: Job, done: boolean) {
  return updateJob(job.id, { status: done ? 'done' : 'todo', done_at: done ? new Date().toISOString() : null });
}

// ---------- time ----------
export type TimeInput = Pick<TimeEntry, 'job_id' | 'member_id' | 'minutes' | 'entry_date' | 'note'>;
export async function addTime(t: TimeInput) {
  const { data, error } = await supabase.from('time_entries').insert(t).select().single();
  if (error) throw error;
  return data as TimeEntry;
}
export async function deleteTime(id: string) {
  const { error } = await supabase.from('time_entries').delete().eq('id', id);
  if (error) throw error;
}

// ---------- payments (atomic, server-side) ----------
export async function payMember(memberId: string) {
  const { data, error } = await supabase.rpc('pay_member', { p_member: memberId });
  if (error) throw error;
  return data as Payment;
}
export async function undoPayment(paymentId: string) {
  const { error } = await supabase.rpc('undo_payment', { p_payment: paymentId });
  if (error) throw error;
}

// ---------- photos ----------
async function householdId() {
  const { data } = await supabase.auth.getUser();
  return data.user?.id ?? 'anon';
}
function path(hh: string, jobId: string, slot: Slot) {
  return `${hh}/${jobId}/${slot}.jpg`;
}

/** Resize to <=1000px JPEG, upload, flag the job. Returns a fresh signed URL. */
export async function uploadPhoto(jobId: string, slot: Slot, file: File) {
  const blob = await shrink(file, 1000, 0.6);
  const hh = await householdId();
  const key = path(hh, jobId, slot);
  const up = await supabase.storage.from('job-photos').upload(key, blob, { upsert: true, contentType: 'image/jpeg' });
  if (up.error) throw up.error;
  await updateJob(jobId, slot === 'before' ? { has_before: true } : { has_after: true });
  return signedUrl(jobId, slot);
}
export async function signedUrl(jobId: string, slot: Slot): Promise<string | null> {
  const hh = await householdId();
  const { data } = await supabase.storage.from('job-photos').createSignedUrl(path(hh, jobId, slot), 3600);
  return data?.signedUrl ?? null;
}

function shrink(file: File, max: number, q: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const reader = new FileReader();
    reader.onload = () => {
      img.onload = () => {
        let { width: w, height: h } = img;
        if (w > h && w > max) { h = (h * max) / w; w = max; }
        else if (h > max) { w = (w * max) / h; h = max; }
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        c.getContext('2d')!.drawImage(img, 0, 0, w, h);
        c.toBlob(b => (b ? resolve(b) : reject(new Error('encode failed'))), 'image/jpeg', q);
      };
      img.onerror = reject;
      img.src = reader.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
