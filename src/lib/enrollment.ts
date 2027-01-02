import { nowMs } from "@/lib/format";

/** Baris `rpc_admin_enrollment_summary`. */
export type EnrollmentRow = {
  class_id: string; code: string; title: string; level_number: number; level_title: string; teacher_name: string;
  segment: string; learning_group: string | null; schedule: { weekday: number; time: string; minutes?: number }[];
  starts_on: string; ends_on: string | null; session_count: number; capacity: number; min_quota: number;
  active: number; held: number; waitlisted: number; seats_left: number; quota_deadline: string | null; status: string; quota_met: boolean;
};

export const CLASS_STATUSES = ["draft", "open", "confirmed", "running", "completed", "not_met", "cancelled"];

const iso = (d: Date) => d.toISOString().slice(0, 10);
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

/** Periode dari ?from=&to= (default: awal bulan ini s.d. akhir bulan depan) + filter level/status tervalidasi. */
export function enrollmentPeriod(sp: Record<string, string | string[] | undefined>) {
  const now = new Date(nowMs());
  const defFrom = iso(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)));
  const defTo = iso(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 2, 0)));
  const from = isDate(one(sp.from)) ? one(sp.from) : defFrom;
  const to = isDate(one(sp.to)) ? one(sp.to) : defTo;
  const level = isUuid(one(sp.level)) ? one(sp.level) : null;
  const status = CLASS_STATUSES.includes(one(sp.status)) ? one(sp.status) : null;
  return { from, to: to < from ? from : to, level, status };
}
