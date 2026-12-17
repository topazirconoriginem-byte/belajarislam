import { env } from "@/lib/env";
import { fmtDateTime } from "@/lib/format";

type Rendered = { subject: string; html: string; wa?: { template: string; params: string[] } };

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const wrap = (body: string) =>
  `<div style="font-family:system-ui,sans-serif;max-width:560px;margin:auto;color:#172B4D">` +
  `<h2 style="color:#172B4D;font-family:system-ui,sans-serif;letter-spacing:-0.02em">ilmu<span style="color:#1E5AA8">one</span></h2>${body}` +
  `<p style="color:#4B5563;font-size:12px;margin-top:32px">Email layanan. Anda menerimanya karena memiliki akun di ilmuone, platform belajar Al-Qur'an & Islam online.</p></div>`;
const button = (path: string, text: string) =>
  `<p><a href="${env.siteUrl()}${path}" style="background:#1E5AA8;color:#ffffff;font-weight:600;padding:12px 18px;border-radius:8px;text-decoration:none;display:inline-block">${text}</a></p>`;

/** Template notifikasi berdasarkan kolom `template` di tabel notifications. */
export function render(template: string, p: Record<string, unknown>, rawName: string): Rendered | null {
  const name = esc(rawName);
  switch (template) {
    case "recitation_returned":
      return {
        subject: "Setoranmu sudah dikoreksi",
        html: wrap(`<p>Assalamu&#39;alaikum ${name},</p><p>Pengajar telah mengoreksi setoranmu (${p.outcome === "accepted" ? "Diterima" : "Perlu Ulang"}).</p>${button(`/belajar/setoran/${esc(p.submission_id)}`, "Lihat koreksi")}`),
        wa: { template: "setoran_dikembalikan", params: [rawName] },
      };
    case "session_reminder":
      return {
        subject: "Pengingat sesi",
        html: wrap(`<p>Sesi belajarmu dimulai ${p.when === "1h" ? "1 jam lagi" : "besok"}.</p>${button("/belajar", "Buka jadwal")}`),
        wa: { template: p.when === "1h" ? "pengingat_sesi_1jam" : "pengingat_sesi_h1", params: [rawName] },
      };
    case "placement_result":
    case "placement_result_guardian":
      return {
        subject: "Hasil tes penempatan",
        html: wrap(`<p>Hasil tes penempatan sudah tersedia.</p>${button(template.endsWith("guardian") ? "/wali" : "/belajar/tes-penempatan", "Lihat rekomendasi level")}`),
        wa: { template: "hasil_tes_penempatan", params: [rawName] },
      };
    case "trial_scheduled":
    case "trial_rescheduled": {
      const moved = template === "trial_rescheduled";
      return {
        subject: moved ? "Jadwal trial berubah" : p.for_teacher ? "Trial baru di jadwalmu" : "Trial kelasmu sudah terjadwal",
        html: wrap(`<p>Assalamu&#39;alaikum ${name},</p><p>${moved ? "Jadwal trial dipindah ke" : "Trial kelas terjadwal pada"} <b>${esc(fmtDateTime(String(p.start_at)))}</b>, lewat Zoom.</p><p>Tombol masuk aktif 15 menit sebelum mulai.</p>${button(p.for_teacher ? "/pengajar" : "/belajar/trial", p.for_teacher ? "Buka dashboard" : "Lihat trial")}`),
        wa: { template: moved ? "trial_jadwal_berubah" : "trial_terjadwal", params: [rawName, fmtDateTime(String(p.start_at))] },
      };
    }
    case "trial_cancelled":
      return {
        subject: "Trial dibatalkan",
        html: wrap(`<p>Assalamu&#39;alaikum ${name},</p><p>Trial kelas pada <b>${esc(fmtDateTime(String(p.start_at)))}</b> ${p.for_teacher ? "tidak jadi di jadwalmu" : "dibatalkan. Bila kamu sudah membayar, admin akan memproses pengembaliannya"}.</p>${button(p.for_teacher ? "/pengajar" : "/belajar/trial", p.for_teacher ? "Buka dashboard" : "Lihat trial")}`),
        wa: { template: "trial_dibatalkan", params: [rawName, fmtDateTime(String(p.start_at))] },
      };
    case "trial_result":
      return {
        subject: "Saran kelas dari pengajarmu",
        html: wrap(`<p>Assalamu&#39;alaikum ${name},</p><p>Pengajar sudah menuliskan saran kelas setelah trialmu.</p>${button("/belajar/trial", "Lihat saran kelas")}`),
        wa: { template: "hasil_trial", params: [rawName] },
      };
    case "payment_success":
      return { subject: `Pembayaran ${esc(p.number)} berhasil`, html: wrap(`<p>Terima kasih, pembayaran Anda telah kami terima.</p>${button(`/belajar/transaksi/${esc(p.order_id)}`, "Lihat bukti bayar")}`) };
    case "booking_new":
      return { subject: "Booking privat baru", html: wrap(`<p>Ada booking sesi privat baru.</p>${button("/pengajar", "Buka dashboard")}`) };
    case "assignment_new":
      return { subject: "Tugas setoran baru", html: wrap(`<p>Pengajar memberi tugas setoran baru.</p>${button("/belajar", "Kerjakan setoran")}`) };
    case "review_reminder":
      return { subject: "Setoran mendekati tenggat koreksi", html: wrap(`<p>Ada setoran yang harus dikoreksi dalam 12 jam.</p>${button("/pengajar", "Buka antrian koreksi")}`) };
    case "review_overdue":
      return { subject: "Eskalasi: koreksi melewati SLA", html: wrap(`<p>Ada setoran yang melewati SLA koreksi.</p>${button("/musyrif", "Buka dashboard mutu")}`) };
    case "certificate_issued":
      return { subject: "Selamat! Sertifikat level terbit", html: wrap(`<p>Barakallahu fiik, ${name}. Sertifikat nomor ${esc(p.number)} telah terbit.</p>${button(`/sertifikat/${encodeURIComponent(String(p.number))}`, "Lihat sertifikat")}`) };
    case "exam_remedial":
      return { subject: "Hasil ujian level & rencana perbaikan", html: wrap(`<p>Ujian level belum lulus. Rencana perbaikan dan jadwal ujian ulang tersedia.</p>${button("/belajar", "Lihat rencana")}`) };
    case "class_not_met":
      return { subject: "Kelas belum memenuhi kuota", html: wrap(`<p>Kelas yang Anda ikuti belum memenuhi kuota minimum. Admin akan menghubungi Anda untuk opsi penggabungan, jadwal ulang, atau refund.</p>`) };
    case "ops_paid_but_full":
      return { subject: "[OPS] Pembayaran masuk tetapi kelas penuh", html: wrap(`<p>Order ${esc(p.order_id)} perlu ditangani (pindah kelas atau refund).</p>`) };
    case "safeguarding_new":
      return { subject: "[SAFEGUARDING] Laporan baru", html: wrap(`<p>Ada laporan safeguarding baru yang perlu ditangani dalam 48 jam.</p>${button("/privasi/admin", "Buka antrian")}`) };
    case "guardian_weekly": {
      // Ringkasan mingguan orang tua (svc_enqueue_guardian_weekly): sesi, topik yang dibahas, hafalan
      const topics = Array.isArray(p.topics) ? (p.topics as string[]) : [];
      const totals = (p.memorization_totals ?? {}) as Record<string, { total: number; lancar: number }>;
      const memo = Object.entries({ doa: "doa harian", juz30: "surat juz 30", pilihan: "surat pilihan" })
        .filter(([k]) => totals[k]?.total).map(([k, l]) => `${totals[k].lancar}/${totals[k].total} ${l}`).join(", ");
      return {
        subject: `Ringkasan belajar ${String(p.child_name ?? "anak")} minggu ini`,
        html: wrap(`<p>Assalamu&#39;alaikum ${name},</p>
          <p>Minggu ini ${esc(p.child_name)} mengikuti <b>${esc(p.attended)}</b> dari ${esc(p.sessions)} sesi.</p>
          ${topics.length ? `<p>Materi yang dibahas: ${topics.map(esc).join(", ")}.</p>` : ""}
          ${Number(p.memorization_up) > 0 ? `<p>${esc(p.memorization_up)} hafalan naik status minggu ini.</p>` : ""}
          ${memo ? `<p>Hafalan lancar: ${esc(memo)}.</p>` : ""}
          ${button(`/wali/anak/${esc(p.child_id)}`, "Lihat detail")}`),
      };
    }
    default:
      return null;
  }
}
