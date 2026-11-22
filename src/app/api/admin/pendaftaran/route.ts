import { NextResponse, type NextRequest } from "next/server";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { enrollmentPeriod, type EnrollmentRow } from "@/lib/enrollment";
import { WEEKDAYS } from "@/lib/format";

const csv = (v: unknown) => {
  const s = v == null ? "" : String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Unduhan CSV rekap pendaftaran (admin; otorisasi juga dicek di RPC). */
export async function GET(req: NextRequest) {
  await requireRole("admin");
  const per = enrollmentPeriod(Object.fromEntries(req.nextUrl.searchParams.entries()));
  const sb = await createClient();
  const { data, error } = await sb.rpc("rpc_admin_enrollment_summary", { p_from: per.from, p_to: per.to, p_level: per.level, p_status: per.status });
  if (error) return NextResponse.json({ error: "Tidak diizinkan" }, { status: 403 });
  const head = ["kode", "kelas", "level", "pengajar", "segmen", "kelompok", "jadwal", "mulai", "selesai", "jumlah_sesi", "kapasitas", "kuota_min", "aktif", "menunggu_bayar", "daftar_tunggu", "sisa_kursi", "kuota_terpenuhi", "status"];
  const lines = ((data ?? []) as EnrollmentRow[]).map((r) => [
    r.code, r.title, r.level_number, r.teacher_name, r.segment, r.learning_group,
    (r.schedule ?? []).map((s) => `${WEEKDAYS[s.weekday]} ${s.time}`).join(" / "), r.starts_on, r.ends_on, r.session_count,
    r.capacity, r.min_quota, r.active, r.held, r.waitlisted, r.seats_left, r.quota_met ? "ya" : "tidak", r.status,
  ].map(csv).join(","));
  return new NextResponse("﻿" + [head.join(","), ...lines].join("\n"), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="rekap-pendaftaran-${per.from}_${per.to}.csv"`,
      "cache-control": "no-store",
    },
  });
}
