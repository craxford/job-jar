export type Priority = 'low' | 'normal' | 'high';
export type Status = 'todo' | 'doing' | 'done';

export interface Member {
  id: string;
  name: string;
  colour: string;
  rate_pence: number;
  created_at: string;
}

export interface Job {
  id: string;
  title: string;
  notes: string | null;
  assignee_id: string | null;
  status: Status;
  priority: Priority;
  due_date: string | null;
  done_at: string | null;
  has_before: boolean;
  has_after: boolean;
  created_at: string;
}

export interface TimeEntry {
  id: string;
  job_id: string;
  member_id: string | null;
  minutes: number;
  entry_date: string;
  note: string | null;
  paid: boolean;
  payment_id: string | null;
  created_at: string;
}

export interface Payment {
  id: string;
  member_id: string;
  amount_pence: number;
  minutes: number;
  pay_date: string;
  created_at: string;
}

export type Slot = 'before' | 'after';
