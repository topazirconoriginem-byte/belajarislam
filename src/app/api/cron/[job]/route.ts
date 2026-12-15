import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { sendEmail, sendWhatsApp } from "@/lib/integrations/notify";
import { render } from "@/lib/integrations/templates";

/**
 * Job terjadwal (Vercel Cron, lihat vercel.json). Dilindungi CRON_SECRET.
 *  - notifications: kirim outbox email/WhatsApp
 *  - housekeeping: lepas kursi tertahan, cek kuota (NOT_MET), SLA koreksi & pengingat sesi, ringkasan mingguan orang tua
 *  - retention: hapus rekaman sesuai kebijakan retensi & catat hasil (§12.3), termasuk rekaman tes penempatan
 *    yang melewati `placement.audio_retention_days` (default 7 hari, 0027)
 *  - honor: buat draf laporan honor bulan lalu untuk semua pengajar aktif (FR-HON-02)
 */
export const maxDuration = 60;

export async function GET(req: Request, ctx: RouteContext<"/api/cron/[job]">) {
  if (req.headers.get("authorization") !== `Bearer ${env.cronSecret()}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { job } = await ctx.params;
  const sb = createAdminClient();

  switch (job) {
    case "notifications": {
      const { data: rows } = await sb
        .from("notifications")
        .select("id, user_id, channel, template, payload, attempts, profiles!inner(full_name, email, phone, phone_verified_at)")
        .is("sent_at", null)
        .neq("channel", "in_app")
        .lte("send_after", new Date().toISOString())
        .lt("attempts", 5)
        .limit(100);
      const userIds = [...new Set((rows ?? []).map((r) => r.user_id))];
      const { data: prefs } = await sb.from("notification_preferences").select("user_id, email_enabled, whatsapp_enabled").in("user_id", userIds);
      const prefBy = new Map((prefs ?? []).map((x) => [x.user_id, x]));
      let sent = 0;
      for (const n of rows ?? []) {
        const p = n.profiles as unknown as { full_name: string; email: string | null; phone: string | null; phone_verified_at: string | null };
        const pref = prefBy.get(n.user_id) ?? { email_enabled: true, whatsapp_enabled: true };
        const r = render(n.template, (n.payload ?? {}) as Record<string, unknown>, p.full_name);
        try {
          if (r && n.channel === "email" && p.email && pref.email_enabled) await sendEmail(p.email, r.subject, r.html);
          if (r?.wa && n.channel === "whatsapp" && p.phone && pref.whatsapp_enabled) await sendWhatsApp(p.phone, r.wa.template, r.wa.params);
          await sb.from("notifications").update({ sent_at: new Date().toISOString(), attempts: n.attempts + 1 }).eq("id", n.id);
          sent++;
        } catch (e) {
          await sb.from("notifications").update({ attempts: n.attempts + 1, last_error: String(e).slice(0, 500) }).eq("id", n.id);
        }
      }
      return NextResponse.json({ sent });
    }
    case "housekeeping": {
      // Ringkasan mingguan orang tua ikut job harian (batas cron plan Hobby); fungsi hanya mengantre di hari yang ditetapkan kebijakan
      const [holds, quota, sla, weekly] = await Promise.all([
        sb.rpc("fn_release_expired_holds"),
        sb.rpc("fn_check_quota_deadlines"),
        sb.rpc("fn_sla_sweep"),
        sb.rpc("svc_enqueue_guardian_weekly", { p_force: false }),
      ]);
      return NextResponse.json({ holds: holds.data, quota: quota.data, sla: sla.data, weekly: weekly.data,
        errors: [holds.error, quota.error, sla.error, weekly.error].filter(Boolean) });
    }
    case "retention": {
      const { data: rows, error } = await sb.rpc("svc_retention_candidates", { p_limit: 500 });
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      const byCat = new Map<string, { ids: string[]; paths: string[] }>();
      for (const r of (rows ?? []) as { submission_id: string; audio_path: string; category: string }[]) {
        const g = byCat.get(r.category) ?? { ids: [], paths: [] };
        g.ids.push(r.submission_id);
        g.paths.push(r.audio_path);
        byCat.set(r.category, g);
      }
      for (const [cat, g] of byCat) {
        const { error: rmErr } = await sb.storage.from("recitations").remove(g.paths);
        if (!rmErr) await sb.rpc("svc_mark_purged", { p_ids: g.ids, p_category: cat });
      }
      // Rekaman tes penempatan: simpan sementara saja
      const { data: pl } = await sb.rpc("svc_placement_purge_candidates", { p_limit: 500 });
      const plRows = (pl ?? []) as { recording_id: string; audio_path: string }[];
      let placementPurged = 0;
      if (plRows.length) {
        const { error: rmErr } = await sb.storage.from("recitations").remove(plRows.map((r) => r.audio_path));
        if (!rmErr) placementPurged = ((await sb.rpc("svc_mark_placement_purged", { p_ids: plRows.map((r) => r.recording_id) })).data as number) ?? 0;
      }
      return NextResponse.json({ purged: [...byCat.values()].reduce((a, g) => a + g.ids.length, 0), placementPurged });
    }
    case "honor": {
      const now = new Date();
      const lastMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)).toISOString().slice(0, 10);
      const { data: teachers } = await sb.from("teacher_profiles").select("user_id").eq("status", "active");
      for (const t of teachers ?? []) await sb.rpc("fn_generate_honor_statement", { p_teacher: t.user_id, p_month: lastMonth });
      return NextResponse.json({ generated: teachers?.length ?? 0, month: lastMonth });
    }
    default:
      return NextResponse.json({ error: "unknown job" }, { status: 404 });
  }
}
