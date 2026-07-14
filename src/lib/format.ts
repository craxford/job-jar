import type { Job, Priority } from './types';

export const PALETTE = [
  '#ff6b57', '#0fb5ab', '#8b5cf6', '#3d7bfa',
  '#ff7eb0', '#7bc62d', '#d64bd6', '#4f5bd5',
];

export const PRIO: Record<Priority, number> = { high: 0, normal: 1, low: 2 };

export const gbp = (pence: number) => '£' + (pence / 100).toFixed(2);
export const initials = (n: string) => n.trim().slice(0, 1).toUpperCase();

export const fmtMins = (m: number) => {
  const h = Math.floor(m / 60), x = m % 60;
  return h ? `${h}h${x ? ' ' + x + 'm' : ''}` : `${x}m`;
};

export const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const tsDate = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const niceDate = (d: string) =>
  new Date(d + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

export function dayDiff(d: string) {
  const a = new Date(d + 'T00:00'), b = new Date(todayStr() + 'T00:00');
  return Math.round((a.getTime() - b.getTime()) / 86400000);
}

export function dueInfo(j: Job): { cls: 'over' | 'soon' | 'later'; txt: string } | null {
  if (!j.due_date || j.status === 'done') return null;
  const d = dayDiff(j.due_date);
  if (d < 0) return { cls: 'over', txt: 'Overdue · ' + niceDate(j.due_date) };
  if (d === 0) return { cls: 'soon', txt: 'Due today' };
  if (d === 1) return { cls: 'soon', txt: 'Due tomorrow' };
  return { cls: 'later', txt: 'Due ' + niceDate(j.due_date) };
}

export function planSort(a: Job, b: Job) {
  const pa = PRIO[a.priority], pb = PRIO[b.priority];
  if (pa !== pb) return pa - pb;
  const da = a.due_date || '', db = b.due_date || '';
  if (da && db && da !== db) return da < db ? -1 : 1;
  if (da && !db) return -1;
  if (!da && db) return 1;
  return b.created_at < a.created_at ? -1 : 1;
}

export function mondayOf(d: string) {
  const dt = new Date(d + 'T00:00');
  const off = (dt.getDay() + 6) % 7;
  dt.setDate(dt.getDate() - off);
  return dt;
}

export type Range = 'week' | 'month' | 'all';

export function rangeStart(range: Range) {
  const now = new Date(todayStr() + 'T00:00');
  if (range === 'week') return mondayOf(todayStr());
  if (range === 'month') { const m = new Date(now); m.setDate(1); return m; }
  return new Date(0);
}

export const inRange = (d: string, range: Range) =>
  new Date(d + 'T00:00') >= rangeStart(range);

export function dayLabel(d: string) {
  const diff = dayDiff(d);
  if (diff === 0) return 'Today';
  if (diff === -1) return 'Yesterday';
  return new Date(d + 'T00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}
