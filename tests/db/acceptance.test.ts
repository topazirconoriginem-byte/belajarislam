/**
 * Uji acceptance criteria R1 (PRD §18) langsung terhadap skema, RLS, dan RPC.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { createDb, type Db } from "./harness";

let db: Db;
const ids: Record<string, string> = {};

const ym = (yearsAgo: number) => {
  const d = new Date();
  return `${d.getFullYear() - yearsAgo}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
const one = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows[0];

async function expectErr(p: Promise<unknown>, code: string) {
  await expect(p).rejects.toThrow(new RegExp(code));
}

beforeAll(async () => {
  db = await createDb();
  ids.teacher = await db.signUp("ustadz@x.id", { full_name: "Ustadz Fulan", birth_ym: ym(25), learning_group: "ikhwan" });
  ids.teacher2 = await db.signUp("ustadz2@x.id", { full_name: "Ustadz Kedua", birth_ym: ym(27), learning_group: "ikhwan" });
  ids.musyrif = await db.signUp("musyrif@x.id", { full_name: "Musyrif", birth_ym: ym(40), learning_group: "ikhwan" });
  ids.admin = await db.signUp("admin@x.id", { full_name: "Admin Ops", birth_ym: ym(30), learning_group: "ikhwan" });
  ids.finance1 = await db.signUp("fin1@x.id", { full_name: "Finance Satu", birth_ym: ym(30), learning_group: "akhwat" });
  ids.finance2 = await db.signUp("fin2@x.id", { full_name: "Finance Dua", birth_ym: ym(30), learning_group: "akhwat" });
  ids.adult = await db.signUp("dewasa@x.id", { full_name: "Ahmad Dewasa", birth_ym: ym(32), learning_group: "ikhwan" });
  ids.other = await db.signUp("lain@x.id", { full_name: "Orang Lain", birth_ym: ym(33), learning_group: "ikhwan" });
  await db.exec(`
    insert into user_roles (user_id, role) values
      ('${ids.teacher}', 'teacher'), ('${ids.teacher2}', 'teacher'), ('${ids.musyrif}', 'musyrif'),
      ('${ids.admin}', 'admin'), ('${ids.finance1}', 'finance'), ('${ids.finance2}', 'finance'), ('${ids.musyrif}', 'teacher');
    insert into teacher_profiles (user_id, display_name, status, supervisor_id, can_teach_minors, safeguarding_trained_at, profile_verified_at)
    values ('${ids.teacher}', 'Ustadz Fulan', 'active', '${ids.musyrif}', true, now(), now()),
           ('${ids.teacher2}', 'Ustadz Kedua', 'active', '${ids.musyrif}', false, null, now());
    insert into teacher_availability (teacher_id, weekday, start_time, end_time)
      select '${ids.teacher}', d, '06:00', '22:00' from generate_series(0, 6) d;
  `);
  const prog = await one<{ id: string }>(`insert into programs (slug, title, status) values ('tahsin','Tahsin','published') returning id`);
  ids.program = prog.id;
  const lvl = await one<{ id: string }>(`insert into levels (program_id, number, title, status) values ($1, 1, 'Membaca Lancar', 'published') returning id`, [prog.id]);
  ids.level = lvl.id;
  await db.query(`insert into level_competencies (level_id, competency_id) select $1, id from competencies where code in ('kelancaran','mad')`, [lvl.id]);
  // Alur setoran lama tetap diuji; default produksi mematikannya (lihat tes "Segmen anak & privat dinamis").
  await db.query(`update policy_settings set value = 'true' where key = 'feature.recitation'`);
});

describe("Akun & Wali", () => {
  it("pengguna <13 tahun tidak dapat membuat akun", async () => {
    await expectErr(db.signUp("anak@x.id", { full_name: "Anak", birth_ym: ym(11), learning_group: "ikhwan" }), "NHW_UNDER_13");
  });

  it("remaja tertahan PENDING_GUARDIAN dan tidak dapat bertransaksi/mengunggah sebelum persetujuan", async () => {
    ids.teen = await db.signUp("remaja@x.id", { full_name: "Remaja", birth_ym: ym(15), learning_group: "ikhwan", flow: "teen" });
    const p = await one<{ status: string; account_type: string }>(`select status, account_type from profiles where id=$1`, [ids.teen]);
    expect(p).toEqual({ status: "pending_guardian", account_type: "minor" });
    await expectErr(db.as(ids.teen, (tx) => tx.query(`select rpc_start_placement($1)`, [ids.program])), "NHW_ACCOUNT_NOT_ACTIVE");
  });

  it("persetujuan wali tercatat dengan versi, waktu, identitas; akun remaja aktif", async () => {
    const tok = await one<{ t: string }>(`select svc_request_guardian_consent($1, 'wali@x.id') t`, [ids.teen]);
    ids.guardian = await db.signUp("wali@x.id", { full_name: "Bapak Wali", birth_ym: ym(45), learning_group: "ikhwan", flow: "guardian" });
    // tanpa verifikasi WhatsApp ditolak
    await expectErr(db.as(ids.guardian, (tx) => tx.query(`select rpc_guardian_approve($1, 'v1')`, [tok.t])), "NHW_PHONE_UNVERIFIED");
    await db.query(`update profiles set phone='+628123456789', phone_verified_at=now() where id=$1`, [ids.guardian]);
    // akun lain dengan email berbeda tidak dapat memakai token
    await db.query(`update profiles set phone_verified_at=now() where id=$1`, [ids.other]);
    await expectErr(db.as(ids.other, (tx) => tx.query(`select rpc_guardian_approve($1, 'v1')`, [tok.t])), "NHW_EMAIL_MISMATCH");
    await db.as(ids.guardian, (tx) => tx.query(`select rpc_guardian_approve($1, 'v1')`, [tok.t]));
    const c = await one<{ document_version: string; granted_by_user_id: string }>(
      `select document_version, granted_by_user_id from consent_records where subject_user_id=$1 and kind='guardian_consent'`, [ids.teen]);
    expect(c).toEqual({ document_version: "v1", granted_by_user_id: ids.guardian });
    expect((await one<{ status: string }>(`select status from profiles where id=$1`, [ids.teen])).status).toBe("active");
  });

  it("wali hanya melihat data remaja yang ditautkan", async () => {
    const rows = await db.as(ids.guardian, (tx) => tx.query<{ id: string }>(`select id from profiles where id in ($1, $2)`, [ids.teen, ids.adult]));
    expect(rows.rows.map((r) => r.id)).toEqual([ids.teen]);
  });

  it("OTP WhatsApp diverifikasi via hash, kode salah ditolak", async () => {
    const code = (await one<{ c: string }>(`select svc_start_phone_verification($1, '+628111111111') c`, [ids.adult])).c;
    const bad = await db.as(ids.adult, (tx) => tx.query<{ ok: boolean }>(`select rpc_verify_phone('000000x') ok`));
    expect(bad.rows[0].ok).toBe(false);
    const ok = await db.as(ids.adult, (tx) => tx.query<{ ok: boolean }>(`select rpc_verify_phone($1) ok`, [code]));
    expect(ok.rows[0].ok).toBe(true);
  });
});

describe("Kelas & Booking", () => {
  it("kelas tidak dapat dibuat dengan kapasitas >10", async () => {
    await expectErr(db.query(`insert into classes (title, level_id, format, segment, learning_group, teacher_id, capacity, min_quota)
      values ('X', $1, 'group', 'adult', 'ikhwan', $2, 11, 5)`, [ids.level, ids.teacher]), "NHW_CAPACITY|capacity_rules");
  });

  it("aturan penugasan sesama jenis & safeguarding ditegakkan saat membuat kelas", async () => {
    await expectErr(db.query(`insert into classes (title, level_id, format, segment, learning_group, teacher_id, capacity, min_quota)
      values ('X', $1, 'group', 'adult', 'akhwat', $2, 8, 5)`, [ids.level, ids.teacher]), "NHW_ASSIGNMENT_RULE");
    await expectErr(db.query(`insert into classes (title, level_id, format, segment, learning_group, teacher_id, capacity, min_quota)
      values ('X', $1, 'group', 'minor', 'ikhwan', $2, 8, 5)`, [ids.level, ids.teacher2]), "NHW_TEACHER_NO_SAFEGUARDING");
  });

  it("kelas tidak menerima peserta melebihi kapasitas", async () => {
    const c = await one<{ id: string }>(`insert into classes (title, level_id, format, segment, learning_group, teacher_id, capacity, min_quota, status)
      values ('Kecil', $1, 'group', 'adult', 'ikhwan', $2, 1, 1, 'open') returning id`, [ids.level, ids.teacher]);
    ids.smallClass = c.id;
    await db.query(`insert into class_members (class_id, user_id, status) values ($1, $2, 'active')`, [c.id, ids.adult]);
    await expectErr(db.query(`insert into class_members (class_id, user_id, status) values ($1, $2, 'active')`, [c.id, ids.other]), "NHW_CLASS_FULL");
  });

  it("kelas yang tidak memenuhi kuota pada batas waktu menjadi NOT_MET", async () => {
    const c = await one<{ id: string }>(`insert into classes (title, level_id, format, segment, learning_group, teacher_id, capacity, min_quota, status, quota_deadline)
      values ('Sepi', $1, 'group', 'adult', 'ikhwan', $2, 8, 5, 'open', now() - interval '1 minute') returning id`, [ids.level, ids.teacher]);
    await db.query(`select fn_check_quota_deadlines()`);
    expect((await one<{ status: string }>(`select status from classes where id=$1`, [c.id])).status).toBe("not_met");
  });

  it("pengajar tidak dapat terjadwal di dua sesi bertumpuk", async () => {
    await db.query(`insert into sessions (class_id, teacher_id, start_at, end_at) values ($1, $2, '2030-01-01 12:00Z', '2030-01-01 13:30Z')`, [ids.smallClass, ids.teacher]);
    await expectErr(db.query(`insert into sessions (class_id, teacher_id, start_at, end_at) values ($1, $2, '2030-01-01 13:00Z', '2030-01-01 14:00Z')`,
      [ids.smallClass, ids.teacher]), "teacher_no_overlap");
  });

  it("booking privat memakai kredit; pembatalan mengikuti kebijakan & tercatat di ledger", async () => {
    const prod = await one<{ id: string }>(`insert into products (kind, name, credits, price_idr) values ('private_credits', '4 sesi', 4, 400000) returning id`);
    const order = await db.as(ids.adult, (tx) => tx.query<{ id: string }>(`select rpc_create_order($1, $2) id`, [prod.id, ids.adult]));
    ids.order = order.rows[0].id;
    await db.query(`update orders set gateway_ref='inv-1' where id=$1`, [ids.order]);
    expect((await one<{ r: string }>(`select svc_apply_payment('evt-1', '{}', 'inv-1', 'PAID', 'QRIS', 'QRIS', 400000) r`)).r).toBe("paid");
    // AC: webhook ulang tidak menggandakan kredit
    expect((await one<{ r: string }>(`select svc_apply_payment('evt-1', '{}', 'inv-1', 'PAID', 'QRIS', 'QRIS', 400000) r`)).r).toBe("duplicate");
    expect((await one<{ r: string }>(`select svc_apply_payment('evt-2', '{}', 'inv-1', 'PAID', 'QRIS', 'QRIS', 400000) r`)).r).toBe("already_paid");
    expect((await one<{ b: number }>(`select credit_balance($1) b`, [ids.adult])).b).toBe(4);

    // Slot jauh di depan (≥12 jam) → pembatalan mengembalikan kredit
    const far = await one<{ t: string }>(`select (date_trunc('day', now() + interval '3 days') + interval '3 hours')::timestamptz t`); // 10:00 WIB
    const b1 = await db.as(ids.adult, (tx) => tx.query<{ b: string[] }>(`select rpc_book_private($1, $2, $3, $4, 60, 1) b`, [ids.adult, ids.teacher, ids.level, far.t]));
    expect((await one<{ b: number }>(`select credit_balance($1) b`, [ids.adult])).b).toBe(3);
    const st = await db.as(ids.adult, (tx) => tx.query<{ s: string }>(`select rpc_cancel_booking($1, 'berhalangan') s`, [b1.rows[0].b[0]]));
    expect(st.rows[0].s).toBe("cancelled_by_learner");
    expect((await one<{ b: number }>(`select credit_balance($1) b`, [ids.adult])).b).toBe(4);

    // Booking lalu "terlambat" (<12 jam): kredit hangus
    const b2 = await db.as(ids.adult, (tx) => tx.query<{ b: string[] }>(`select rpc_book_private($1, $2, $3, $4, 60, 1) b`, [ids.adult, ids.teacher, ids.level, far.t]));
    await db.query(`update sessions set start_at = now() + interval '5 hours', end_at = now() + interval '6 hours'
                     where id = (select session_id from bookings where id = $1)`, [b2.rows[0].b[0]]);
    const st2 = await db.as(ids.adult, (tx) => tx.query<{ s: string }>(`select rpc_cancel_booking($1) s`, [b2.rows[0].b[0]]));
    expect(st2.rows[0].s).toBe("cancelled_late");
    expect((await one<{ b: number }>(`select credit_balance($1) b`, [ids.adult])).b).toBe(3);
    const ledger = await db.query<{ reason: string }>(`select reason from credit_ledger where user_id=$1 order by created_at, reason`, [ids.adult]);
    expect(ledger.rows.map((r) => r.reason).sort()).toEqual(["booking", "booking", "cancel_refund", "purchase"]);
  });

  it("aturan sesama jenis ditegakkan saat booking privat", async () => {
    const akhwat = await db.signUp("akhwat@x.id", { full_name: "Fatimah", birth_ym: ym(28), learning_group: "akhwat" });
    await db.query(`insert into credit_ledger (user_id, delta, reason, balance_after) values ($1, 2, 'admin_adjust', 2)`, [akhwat]);
    await expectErr(db.as(akhwat, (tx) => tx.query(`select rpc_book_private($1, $2, $3, now() + interval '3 days', 60, 1)`, [akhwat, ids.teacher, ids.level])), "NHW_ASSIGNMENT_RULE");
  });
});

describe("Sesi Live", () => {
  it("link hanya untuk peserta terdaftar, aktif 15 menit sebelum sesi, dan tercatat di audit", async () => {
    const s = await one<{ id: string }>(`insert into sessions (class_id, teacher_id, start_at, end_at) values ($1, $2, now() + interval '10 minutes', now() + interval '100 minutes') returning id`, [ids.smallClass, ids.teacher]);
    await db.as(ids.teacher, (tx) => tx.query(`select rpc_set_meeting_link($1, 'https://zoom.us/j/123')`, [s.id]));
    // tabel link tidak dapat dibaca langsung
    const direct = await db.as(ids.adult, (tx) => tx.query(`select * from session_meeting_links`));
    expect(direct.rows).toHaveLength(0);
    await expectErr(db.as(ids.other, (tx) => tx.query(`select rpc_get_join_url($1)`, [s.id])), "NHW_FORBIDDEN");
    const url = await db.as(ids.adult, (tx) => tx.query<{ u: string }>(`select rpc_get_join_url($1) u`, [s.id]));
    expect(url.rows[0].u).toBe("https://zoom.us/j/123");
    const a = await one<{ n: number }>(`select count(*)::int n from audit_events where action='LIVE_LINK_ACCESSED' and actor_id=$1`, [ids.adult]);
    expect(a.n).toBe(1);
  });
});

describe("Setoran & Penilaian", () => {
  it("setoran → koreksi rubrik + komentar bertanda waktu → progres penguasaan", async () => {
    const asg = await db.as(ids.teacher, (tx) => tx.query<{ id: string }>(`select rpc_create_assignment($1, 'Al-Fatihah', 'Baca 1-7', now() + interval '2 days') id`, [ids.smallClass]));
    const sub = await db.as(ids.adult, (tx) => tx.query<{ id: string }>(`select id from rpc_create_submission($1, $2)`, [ids.smallClass, asg.rows[0].id]));
    const sid = sub.rows[0].id;
    const path = `${ids.adult}/${sid}.webm`;
    await expectErr(db.as(ids.adult, (tx) => tx.query(`select rpc_submit_recitation($1, $2, 'audio/webm', 120)`, [sid, path])), "NHW_UPLOAD_MISSING");
    await db.query(`insert into storage.objects (bucket_id, name) values ('recitations', $1)`, [path]);
    await expectErr(db.as(ids.adult, (tx) => tx.query(`select rpc_submit_recitation($1, $2, 'audio/webm', 900)`, [sid, path])), "NHW_DURATION");
    await db.as(ids.adult, (tx) => tx.query(`select rpc_submit_recitation($1, $2, 'audio/webm', 120)`, [sid, path]));

    const comps = await db.query<{ id: string }>(`select competency_id id from level_competencies where level_id=$1`, [ids.level]);
    const scores = Object.fromEntries(comps.rows.map((c) => [c.id, 3]));
    await expectErr(db.as(ids.other, (tx) => tx.query(`select rpc_review_submission($1, 'accepted', 'ok', $2)`, [sid, scores])), "NHW_FORBIDDEN");
    await db.as(ids.teacher, (tx) => tx.query(`select rpc_review_submission($1, 'accepted', 'Bagus', $2, $3)`,
      [sid, scores, JSON.stringify([{ timestamp_ms: 4200, comment: "Mad thabi'i 2 harakat" }])]));
    const prog = await db.as(ids.adult, (tx) => tx.query<{ p: { mastery: { pct: number } } }>(`select fn_class_progress($1, $2) p`, [ids.smallClass, ids.adult]));
    expect(prog.rows[0].p.mastery.pct).toBe(100);
    // Peserta lain tidak dapat membaca setoran
    const leak = await db.as(ids.other, (tx) => tx.query(`select * from recitation_submissions where id=$1`, [sid]));
    expect(leak.rows).toHaveLength(0);
  });

  it("kelulusan level butuh persetujuan musyrif (berbeda dari penilai) & syahadah terbit", async () => {
    const asg = await db.as(ids.teacher, (tx) => tx.query<{ id: string }>(`select rpc_assign_level_exam($1, $2, now() + interval '3 days') id`, [ids.smallClass, [ids.adult]]));
    const sub = await db.as(ids.adult, (tx) => tx.query<{ id: string }>(`select id from rpc_create_submission($1, $2)`, [ids.smallClass, asg.rows[0].id]));
    const sid = sub.rows[0].id;
    await db.query(`insert into storage.objects (bucket_id, name) values ('recitations', $1)`, [`${ids.adult}/${sid}.webm`]);
    await db.as(ids.adult, (tx) => tx.query(`select rpc_submit_recitation($1, $2, 'audio/webm', 200)`, [sid, `${ids.adult}/${sid}.webm`]));
    const comps = await db.query<{ id: string }>(`select competency_id id from level_competencies where level_id=$1`, [ids.level]);
    await db.as(ids.teacher, (tx) => tx.query(`select rpc_review_submission($1, 'accepted', 'Lulus', $2)`, [sid, Object.fromEntries(comps.rows.map((c) => [c.id, 4]))]));
    const exam = await one<{ id: string }>(`select id from level_exams where learner_id=$1`, [ids.adult]);
    await expectErr(db.as(ids.teacher, (tx) => tx.query(`select rpc_decide_level_exam($1, true)`, [exam.id])), "NHW_FORBIDDEN");
    const r = await db.as(ids.musyrif, (tx) => tx.query<{ r: { passed: boolean; certificate: string } }>(`select rpc_decide_level_exam($1, true) r`, [exam.id]));
    expect(r.rows[0].r.passed).toBe(true);
    const v = await db.as(null, (tx) => tx.query<{ valid: boolean; learner_name: string }>(`select * from rpc_verify_certificate($1)`, [r.rows[0].r.certificate]));
    expect(v.rows[0]).toMatchObject({ valid: true, learner_name: "Ahmad Dewasa" });
  });
});

describe("Pembayaran, Honor, Privasi", () => {
  it("refund membutuhkan dua orang berbeda", async () => {
    const rf = await db.as(ids.finance1, (tx) => tx.query<{ id: string }>(`select rpc_request_refund($1, 100000, 'kompensasi') id`, [ids.order]));
    await expectErr(db.as(ids.finance1, (tx) => tx.query(`select rpc_decide_refund($1, true)`, [rf.rows[0].id])), "NHW_MAKER_CHECKER");
    await db.as(ids.finance2, (tx) => tx.query(`select rpc_decide_refund($1, true)`, [rf.rows[0].id]));
    expect((await one<{ status: string }>(`select status from refunds where id=$1`, [rf.rows[0].id])).status).toBe("approved");
  });

  it("honor dihitung dari koreksi tercatat", async () => {
    await db.query(`insert into honor_schemes (per_group_session_idr, per_private_session_idr, per_review_idr, per_exam_idr, effective_from) values (100000, 75000, 5000, 20000, '2020-01-01')`);
    const st = await one<{ id: string }>(`select fn_generate_honor_statement($1, date_trunc('month', now())::date) id`, [ids.teacher]);
    const lines = await db.query<{ kind: string }>(`select kind from honor_lines where statement_id=$1 order by kind`, [st.id]);
    // privat: peserta batal mendadak → pengajar tetap dibayar (§5.4)
    expect(lines.rows.map((l) => l.kind)).toEqual(["exam", "private_session", "review"]);
    expect(Number((await one<{ total_idr: string }>(`select total_idr from honor_statements where id=$1`, [st.id])).total_idr)).toBe(100000);
  });

  it("audit log tidak dapat diubah atau dihapus", async () => {
    await expectErr(db.query(`update audit_events set action='X'`), "append-only");
    await expectErr(db.query(`delete from audit_events`), "append-only");
    // 0027: tugas privacy admin digabung ke admin — admin membaca audit, peran lain tidak
    expect((await db.as(ids.admin, (tx) => tx.query(`select * from audit_events`))).rows.length).toBeGreaterThan(0);
    expect((await db.as(ids.teacher, (tx) => tx.query(`select * from audit_events`))).rows).toHaveLength(0);
  });

  it("peserta tidak dapat mengirim pesan ke peserta lain", async () => {
    await expectErr(db.as(ids.adult, (tx) => tx.query(`select rpc_send_message($1, $2, 'halo')`, [ids.adult, ids.other])), "NHW_FORBIDDEN");
    await db.as(ids.adult, (tx) => tx.query(`select rpc_send_message($1, $2, 'Assalamualaikum ustadz')`, [ids.adult, ids.teacher]));
  });

  it("laporan safeguarding hanya terlihat pelapor & petugas privasi (admin)", async () => {
    await db.as(ids.guardian, (tx) => tx.query(`insert into safeguarding_reports (reporter_id, category, description) values ($1, 'lainnya', 'uji')`, [ids.guardian]));
    expect((await db.as(ids.teacher, (tx) => tx.query(`select * from safeguarding_reports`))).rows).toHaveLength(0);
    expect((await db.as(ids.admin, (tx) => tx.query(`select * from safeguarding_reports`))).rows).toHaveLength(1); // 0027: admin = petugas privasi
    expect((await db.as(ids.guardian, (tx) => tx.query(`select * from safeguarding_reports`))).rows).toHaveLength(1);
  });
});

describe("Konten", () => {
  it("materi tidak dapat dipublikasikan tanpa persetujuan reviewer", async () => {
    const m = await one<{ id: string }>(`insert into modules (level_id, title, status) values ($1, 'Modul 1', 'published') returning id`, [ids.level]);
    await expectErr(db.query(`insert into lessons (module_id, title, kind, status) values ($1, 'L', 'reading', 'published')`, [m.id]), "NHW_REVIEW_REQUIRED");
    const l = await one<{ id: string }>(`insert into lessons (module_id, title, kind) values ($1, 'L', 'reading') returning id`, [m.id]);
    await db.query(`insert into user_roles values ($1, 'content_reviewer')`, [ids.admin]);
    await db.as(ids.teacher, (tx) => tx.query(`select rpc_review_lesson($1, 'submit')`, [l.id]));
    await expectErr(db.as(ids.admin, (tx) => tx.query(`select rpc_review_lesson($1, 'board_approve')`, [l.id])), "NHW_FORBIDDEN");
    await db.as(ids.musyrif, (tx) => tx.query(`select rpc_review_lesson($1, 'musyrif_ok')`, [l.id]));
    await db.as(ids.admin, (tx) => tx.query(`select rpc_review_lesson($1, 'board_approve')`, [l.id]));
    await db.as(ids.admin, (tx) => tx.query(`select rpc_review_lesson($1, 'publish')`, [l.id]));
    expect((await one<{ status: string }>(`select status from lessons where id=$1`, [l.id])).status).toBe("published");
  });
});

describe("Enhancement katalog & admin", () => {
  it("tabel pengguna admin: filter peran, cari, paginasi; non-admin ditolak", async () => {
    const r = await db.as(ids.admin, (tx) => tx.query<{ email: string; total: string }>(`select email, total from rpc_admin_users(null, 'finance', null, null, 'email', false, 1, 0)`));
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0].email).toBe("fin1@x.id");
    expect(Number(r.rows[0].total)).toBe(2);
    const q = await db.as(ids.admin, (tx) => tx.query<{ email: string }>(`select email from rpc_admin_users('dewasa')`));
    expect(q.rows.map((x) => x.email)).toEqual(["dewasa@x.id"]);
    await expectErr(db.as(ids.adult, (tx) => tx.query(`select * from rpc_admin_users()`)), "NHW_FORBIDDEN");
  });

  it("durasi privat divalidasi dari kebijakan", async () => {
    await db.query(`insert into credit_ledger (user_id, delta, reason, balance_after) values ($1, 1, 'admin_adjust', 1)`, [ids.other]);
    await expectErr(db.as(ids.other, (tx) => tx.query(`select rpc_book_private($1, $2, $3, now() + interval '3 days', 30, 1)`, [ids.other, ids.teacher, ids.level])), "NHW_BAD_INPUT");
  });

  it("ubah jadwal kelas membuat ulang sesi mendatang", async () => {
    const c = await one<{ id: string }>(`insert into classes (title, level_id, format, segment, learning_group, teacher_id, capacity, min_quota, status, schedule, starts_on, ends_on)
      values ('Jadwal', $1, 'group', 'adult', 'ikhwan', $2, 8, 5, 'open', '[]', current_date + 40, current_date + 54) returning id`, [ids.level, ids.teacher]);
    const n = await db.as(ids.admin, (tx) => tx.query<{ n: number }>(`select rpc_update_class_schedule($1, '[{"weekday":1,"time":"06:00","minutes":60}]', current_date + 40, current_date + 54) n`, [c.id]));
    expect(n.rows[0].n).toBeGreaterThanOrEqual(2);
    await expectErr(db.as(ids.admin, (tx) => tx.query(`select rpc_update_class_schedule($1, '[{"weekday":1,"time":"06:00","minutes":20}]', current_date + 40, current_date + 54)`, [c.id])), "NHW_BAD_INPUT");
  });
});


describe("Kurikulum yang bisa dikustom", () => {
  it("template rubrik bawaan diterapkan ke level; rubrik level bisa disimpan jadi template sendiri", async () => {
    const lvl = await one<{ id: string }>(`insert into levels (program_id, number, title) values ($1, 9, 'Level Uji Rubrik') returning id`, [ids.program]);
    const tpl = await one<{ id: string }>(`select id from rubric_templates where name like 'Menengah%'`);
    const n = await db.as(ids.admin, (tx) => tx.query<{ n: number }>(`select rpc_apply_rubric_template($1, $2) n`, [lvl.id, tpl.id]));
    expect(n.rows[0].n).toBe(4);
    const saved = await db.as(ids.admin, (tx) => tx.query<{ id: string }>(`select rpc_save_level_rubric_as_template($1, 'Rubrik kustom') id`, [lvl.id]));
    const items = await one<{ c: string }>(`select count(*) c from rubric_template_items where template_id=$1`, [saved.rows[0].id]);
    expect(Number(items.c)).toBe(4);
    await expectErr(db.as(ids.adult, (tx) => tx.query(`select rpc_apply_rubric_template($1, $2)`, [lvl.id, tpl.id])), "NHW_FORBIDDEN");
  });

  it("admin bisa menambah kompetensi; template sistem tidak bisa diubah admin biasa", async () => {
    await db.as(ids.admin, (tx) => tx.query(`insert into competencies (code, name, sort_order) values ('gharib', 'Bacaan gharib', 8)`));
    const sys = await one<{ id: string }>(`select id from rubric_templates where is_system limit 1`);
    const r = await db.as(ids.admin, (tx) => tx.query(`update rubric_templates set name = 'x' where id = $1 returning id`, [sys.id]));
    expect(r.rows).toHaveLength(0);
  });
});

describe("Kredibilitas pengajar", () => {
  it("kredensial baru pending, publik hanya melihat yang terverifikasi; ubah isi → verifikasi ulang", async () => {
    const c = await db.as(ids.admin, (tx) => tx.query<{ id: string; status: string }>(
      `insert into teacher_certifications (teacher_id, kind, title, issuer, status) values ($1, 'sanad', 'Sanad Hafs', 'Syaikh X', 'verified') returning id, status`, [ids.teacher]));
    expect(c.rows[0].status).toBe("pending");
    const id = c.rows[0].id;
    const before = await db.as(ids.adult, (tx) => tx.query(`select id from teacher_certifications where id=$1`, [id]));
    expect(before.rows).toHaveLength(0);
    await expectErr(db.as(ids.admin, (tx) => tx.query(`update teacher_certifications set status='verified' where id=$1`, [id])), "NHW_REVIEW_REQUIRED");
    await expectErr(db.as(ids.admin, (tx) => tx.query(`select rpc_review_credential($1, false)`, [id])), "NHW_BAD_INPUT");
    await db.as(ids.admin, (tx) => tx.query(`select rpc_review_credential($1, true)`, [id]));
    const after = await db.as(ids.adult, (tx) => tx.query(`select id from teacher_certifications where id=$1`, [id]));
    expect(after.rows).toHaveLength(1);
    await expectErr(db.as(ids.adult, (tx) => tx.query(`select rpc_review_credential($1, true)`, [id])), "NHW_FORBIDDEN");
    await db.as(ids.admin, (tx) => tx.query(`update teacher_certifications set title='Sanad Hafs (revisi)' where id=$1`, [id]));
    const re = await one<{ status: string }>(`select status from teacher_certifications where id=$1`, [id]);
    expect(re.status).toBe("pending");
  });
});

describe("Kelas N sesi & materi per sesi", () => {
  it("kelas dibuat dari hari + tanggal mulai + jumlah sesi; libur dilewati; materi template tersalin", async () => {
    const lvl = await one<{ id: string }>(`insert into levels (program_id, number, title, status, session_count) values ($1, 7, 'Level Sesi', 'published', 4) returning id`, [ids.program]);
    for (let i = 1; i <= 4; i++) {
      await db.as(ids.admin, (tx) => tx.query(`select rpc_save_level_session_plan($1, $2, $3, $4, null, $5)`, [lvl.id, i, `Topik ${i}`, `Ringkas ${i}`, `Isi ${i}`]));
    }
    // Mulai 10 hari lagi, Senin & Kamis, libur pada Senin pertama
    const start = await one<{ d: string }>(`select (current_date + 10)::text d`);
    const firstMon = await one<{ d: string }>(`select (current_date + 10 + ((8 - extract(dow from current_date + 10)::int) % 7))::text d`);
    await db.query(`insert into holidays (day, name) values ($1, 'Libur uji') on conflict do nothing`, [firstMon.d]);
    const c = await db.as(ids.admin, (tx) => tx.query<{ id: string; session_count: number; ends_on: string }>(
      `insert into classes (title, level_id, format, segment, learning_group, teacher_id, capacity, min_quota, schedule, starts_on)
       values ('Kelas Sesi', $1, 'group', 'adult', 'ikhwan', $2, 3, 2, '[{"weekday":1,"time":"20:00","minutes":60},{"weekday":4,"time":"20:00","minutes":60}]', $3)
       returning id, session_count, ends_on::text`, [lvl.id, ids.teacher, start.d]));
    const cls = c.rows[0];
    ids.seqClass = cls.id;
    expect(cls.session_count).toBe(4);
    const plans = await one<{ n: string }>(`select count(*) n from class_session_plans where class_id=$1`, [cls.id]);
    expect(Number(plans.n)).toBe(4);
    // draf: garis besar dari tanggal rencana
    const draft = await db.as(ids.admin, (tx) => tx.query<{ seq: number; title: string }>(`select seq, title from rpc_class_session_outline($1)`, [cls.id]));
    expect(draft.rows.map((r) => r.title)).toEqual(["Topik 1", "Topik 2", "Topik 3", "Topik 4"]);

    await db.as(ids.admin, (tx) => tx.query(`select rpc_set_class_status($1, 'open')`, [cls.id]));
    const s = await db.query<{ seq: number; d: string }>(`select seq, (start_at at time zone 'Asia/Jakarta')::date::text d from sessions where class_id=$1 order by seq`, [cls.id]);
    expect(s.rows.map((r) => r.seq)).toEqual([1, 2, 3, 4]);
    expect(s.rows.map((r) => r.d)).not.toContain(firstMon.d);
    const ends = await one<{ ends_on: string }>(`select ends_on::text from classes where id=$1`, [cls.id]);
    expect(ends.ends_on).toBe(s.rows[3].d);

    // edit per kelas tidak mengubah template; reset mengembalikan
    await db.as(ids.admin, (tx) => tx.query(`select rpc_save_class_session_plan($1, 2, 'Khusus kelas ini')`, [cls.id]));
    expect((await one<{ title: string }>(`select title from level_session_plans where level_id=$1 and seq=2`, [lvl.id])).title).toBe("Topik 2");
    await db.as(ids.admin, (tx) => tx.query(`select rpc_reset_class_session_plans($1)`, [cls.id]));
    expect((await one<{ title: string }>(`select title from class_session_plans where class_id=$1 and seq=2`, [cls.id])).title).toBe("Topik 2");
    await expectErr(db.as(ids.adult, (tx) => tx.query(`select rpc_save_class_session_plan($1, 1, 'x')`, [cls.id])), "NHW_FORBIDDEN");
  });

  it("peserta melihat semua sesi; isi materi terkunci sampai jendela buka; publik hanya judul", async () => {
    const cls = ids.seqClass;
    await db.query(`insert into class_members (class_id, user_id, status) values ($1, $2, 'active')`, [cls, ids.adult]);
    // sesi 1 dimajukan ke 2 jam lagi → terbuka (jendela 24 jam)
    await db.query(`update sessions set start_at = now() + interval '2 hours', end_at = now() + interval '3 hours' where class_id=$1 and seq=1`, [cls]);
    const o = await db.as(ids.adult, (tx) => tx.query<{ seq: number; unlocked: boolean; body_md: string | null; summary: string; session_id: string | null }>(
      `select seq, unlocked, body_md, summary, session_id from rpc_class_session_outline($1)`, [cls]));
    expect(o.rows).toHaveLength(4);
    expect(o.rows[0]).toMatchObject({ seq: 1, unlocked: true, body_md: "Isi 1" });
    expect(o.rows[1]).toMatchObject({ seq: 2, unlocked: false, body_md: null, summary: "Ringkas 2" });
    const pub = await db.as(ids.other, (tx) => tx.query<{ body_md: string | null; session_id: string | null; title: string }>(
      `select body_md, session_id, title from rpc_class_session_outline($1)`, [cls]));
    expect(pub.rows).toHaveLength(4);
    expect(pub.rows.every((r) => r.body_md === null && r.session_id === null)).toBe(true);
    const t = await db.as(ids.teacher, (tx) => tx.query<{ unlocked: boolean }>(`select unlocked from rpc_class_session_outline($1)`, [cls]));
    expect(t.rows.every((r) => r.unlocked)).toBe(true);
  });

  it("ubah jadwal mempertahankan sesi berpresensi; nomor kosong diisi lagi hingga N", async () => {
    const cls = ids.seqClass;
    const s1 = await one<{ id: string }>(`select id from sessions where class_id=$1 and seq=1`, [cls]);
    await db.query(`insert into attendance (session_id, user_id, status, marked_by) values ($1, $2, 'present', $3)`, [s1.id, ids.adult, ids.teacher]);
    await db.as(ids.admin, (tx) => tx.query(`select rpc_update_class_schedule($1, '[{"weekday":2,"time":"05:00","minutes":60}]', current_date + 10, null, 4)`, [cls]));
    const s = await db.query<{ seq: number }>(`select seq from sessions where class_id=$1 and status <> 'cancelled' order by seq`, [cls]);
    expect(s.rows.map((r) => r.seq)).toEqual([1, 2, 3, 4]);
    expect((await one<{ id: string }>(`select id from sessions where class_id=$1 and seq=1`, [cls])).id).toBe(s1.id);
  });

  it("teman sekelas baru terlihat setelah kelas dikonfirmasi", async () => {
    const cls = ids.seqClass;
    await db.query(`insert into class_members (class_id, user_id, status) values ($1, $2, 'active')`, [cls, ids.other]);
    const before = await db.as(ids.adult, (tx) => tx.query(`select * from rpc_classmates($1)`, [cls]));
    expect(before.rows).toHaveLength(0);
    await db.as(ids.admin, (tx) => tx.query(`select rpc_set_class_status($1, 'confirmed')`, [cls]));
    const after = await db.as(ids.adult, (tx) => tx.query<{ first_name: string }>(`select first_name from rpc_classmates($1)`, [cls]));
    expect(after.rows.map((r) => r.first_name)).toEqual(["Ahmad", "Orang"]);
  });

  it("rekap pendaftaran per periode untuk admin; non-admin ditolak", async () => {
    const r = await db.as(ids.admin, (tx) => tx.query<{ class_id: string; active: number; seats_left: number; quota_met: boolean; session_count: number }>(
      `select class_id, active, seats_left, quota_met, session_count from rpc_admin_enrollment_summary(current_date, current_date + 30)`));
    const row = r.rows.find((x) => x.class_id === ids.seqClass)!;
    expect(row).toMatchObject({ active: 2, seats_left: 1, quota_met: true, session_count: 4 });
    await expectErr(db.as(ids.adult, (tx) => tx.query(`select * from rpc_admin_enrollment_summary(current_date, current_date + 30)`)), "NHW_FORBIDDEN");
  });

  it("sesi privat mendapat nomor urut otomatis", async () => {
    const s = await db.query<{ seq: number }>(`select seq from sessions where class_id=$1 order by start_at`, [ids.smallClass]);
    expect(s.rows.every((r) => r.seq != null)).toBe(true);
  });
});

describe("Segmen anak, nilai per sesi & privat dinamis", () => {
  const addChild = async (parent: string, name: string, age: number, group = "ikhwan") => {
    const r = await db.as(parent, (tx) => tx.query<{ request_id: string; token: string }>(
      `select * from rpc_guardian_add_child($1, $2, $3)`, [name, ym(age), group]));
    const { request_id, token } = r.rows[0];
    return db.signUp(`anak-${request_id}@anak.invalid`, { flow: "child", child_request_id: request_id, token });
  };

  it("orang tua menambah profil anak tanpa login; flow anak palsu ditolak; usia di luar rentang ditolak", async () => {
    ids.kid1 = await addChild(ids.adult, "Ali Kecil", 4);
    ids.kid2 = await addChild(ids.adult, "Umar Kecil", 5);
    ids.kid8 = await addChild(ids.adult, "Hasan Besar", 8);
    const p = await one<{ account_type: string; status: string }>(`select account_type, status from profiles where id=$1`, [ids.kid1]);
    expect(p).toMatchObject({ account_type: "child", status: "active" });
    expect((await one<{ ok: boolean }>(`select is_guardian_of($1, $2) ok`, [ids.kid1, ids.adult])).ok).toBe(true);
    expect((await one<{ n: string }>(`select count(*) n from user_roles where user_id=$1 and role='guardian'`, [ids.adult])).n).toBe(1);
    await expectErr(db.signUp("palsu@x.id", { flow: "child", child_request_id: "00000000-0000-4000-8000-000000000000", token: "x" }), "NHW_INVITE_INVALID");
    const r = await db.as(ids.adult, (tx) => tx.query<{ request_id: string }>(`select * from rpc_guardian_add_child('Anak X', $1, 'ikhwan')`, [ym(4)]));
    await expectErr(db.signUp("anak-y@anak.invalid", { flow: "child", child_request_id: r.rows[0].request_id, token: "salah" }), "NHW_INVITE_INVALID");
    await expectErr(db.as(ids.adult, (tx) => tx.query(`select * from rpc_guardian_add_child('Bayi', $1, 'ikhwan')`, [ym(1)])), "NHW_AGE_RANGE");
    await expectErr(db.signUp("kecil@x.id", { full_name: "Anak Daftar Sendiri", birth_ym: ym(5), learning_group: "ikhwan" }), "NHW_UNDER_13");
  });

  it("kelas anak campuran: safeguarding pengajar, segmen & rentang usia, order oleh orang tua", async () => {
    await expectErr(db.query(`insert into classes (title, level_id, format, segment, learning_group, teacher_id, capacity, min_quota)
      values ('X', $1, 'group', 'adult', null, $2, 8, 2)`, [ids.level, ids.teacher]), "classes_mixed_group");
    await expectErr(db.query(`insert into classes (title, level_id, format, segment, learning_group, teacher_id, capacity, min_quota)
      values ('X', $1, 'group', 'child', null, $2, 8, 2)`, [ids.level, ids.teacher2]), "NHW_TEACHER_NO_SAFEGUARDING");
    const c = await one<{ id: string }>(`insert into classes (title, level_id, format, segment, learning_group, teacher_id, capacity, min_quota, status)
      values ('Tahsin Anak', $1, 'group', 'child', null, $2, 8, 2, 'open') returning id`, [ids.level, ids.teacher]);
    ids.kidClass = c.id;
    const prod = await one<{ id: string }>(`insert into products (kind, name, class_id, price_idr) values ('group_class', 'Tahsin Anak', $1, 300000) returning id`, [c.id]);
    await expectErr(db.as(ids.other, (tx) => tx.query(`select rpc_create_order($1, $2)`, [prod.id, ids.kid1])), "NHW_GUARDIAN_REQUIRED");
    await db.as(ids.adult, (tx) => tx.query(`select rpc_create_order($1, $2)`, [prod.id, ids.kid1]));
    await expectErr(db.as(ids.adult, (tx) => tx.query(`select rpc_create_order($1, $2)`, [prod.id, ids.kid8])), "NHW_AGE_RANGE");
    await expectErr(db.as(ids.adult, (tx) => tx.query(`select rpc_create_order($1, $2)`, [prod.id, ids.adult])), "NHW_SEGMENT_MISMATCH");
    await expectErr(db.query(`select check_learner_fits_class($1, $2)`, [ids.kid1, ids.smallClass]), "NHW_SEGMENT_MISMATCH");
    await db.query(`update class_members set status='active' where class_id=$1 and user_id=$2`, [c.id, ids.kid1]);
    // notifikasi untuk anak dialihkan ke orang tua
    await db.query(`insert into notifications (user_id, channel, template) values ($1, 'email', 'uji_anak')`, [ids.kid1]);
    const n = await one<{ user_id: string; child: string }>(`select user_id, payload->>'child_id' child from notifications where template='uji_anak'`);
    expect(n).toEqual({ user_id: ids.adult, child: ids.kid1 });
  });

  it("nilai per sesi oleh pengajar → terbaca orang tua & mengisi penguasaan; link sesi bisa dibuka orang tua", async () => {
    const s = await one<{ id: string }>(`insert into sessions (class_id, teacher_id, start_at, end_at) values ($1, $2, now() - interval '5 minutes', now() + interval '9 minutes') returning id`,
      [ids.kidClass, ids.teacher]);
    const rows = JSON.stringify([{ user_id: ids.kid1, status: "present", score: 4, note: "Makhraj ba sudah tepat" }]);
    await expectErr(db.as(ids.teacher2, (tx) => tx.query(`select rpc_save_session_assessment($1, $2)`, [s.id, rows])), "NHW_FORBIDDEN");
    await expectErr(db.as(ids.teacher, (tx) => tx.query(`select rpc_save_session_assessment($1, $2)`,
      [s.id, JSON.stringify([{ user_id: ids.kid1, status: "present", score: 9 }])])), "NHW_BAD_INPUT");
    await db.as(ids.teacher, (tx) => tx.query(`select rpc_save_session_assessment($1, $2)`, [s.id, rows]));
    const a = await db.as(ids.adult, (tx) => tx.query<{ score: number; teacher_note: string }>(`select score, teacher_note from attendance where session_id=$1`, [s.id]));
    expect(a.rows[0]).toEqual({ score: 4, teacher_note: "Makhraj ba sudah tepat" });
    const pr = await db.as(ids.adult, (tx) => tx.query<{ p: { mastery: { pct: number; source: string } } }>(`select fn_class_progress($1, $2) p`, [ids.kidClass, ids.kid1]));
    expect(pr.rows[0].p.mastery).toMatchObject({ pct: 80, source: "session" });
    await db.query(`insert into session_meeting_links (session_id, join_url, updated_by) values ($1, 'https://zoom.us/j/1', $2)`, [s.id, ids.teacher]);
    const url = await db.as(ids.adult, (tx) => tx.query<{ u: string }>(`select rpc_get_join_url($1) u`, [s.id]));
    expect(url.rows[0].u).toBe("https://zoom.us/j/1");
    await expectErr(db.as(ids.other, (tx) => tx.query(`select rpc_get_join_url($1)`, [s.id])), "NHW_FORBIDDEN");
  });

  it("setoran audio mati: tugas non-ujian ditolak", async () => {
    await db.query(`update policy_settings set value = 'false' where key = 'feature.recitation'`);
    await expectErr(db.as(ids.teacher, (tx) => tx.query(`select rpc_create_assignment($1, 'Rekam', 'x', now() + interval '1 day')`, [ids.kidClass])), "NHW_FEATURE_OFF");
    await db.query(`update policy_settings set value = 'true' where key = 'feature.recitation'`);
  });

  it("privat keluarga: satu paket untuk beberapa peserta, kredit per sesi, batas peserta", async () => {
    const prod = await one<{ id: string }>(`insert into products (kind, name, credits, price_idr, max_participants, session_minutes, audience)
      values ('private_credits', 'Privat Keluarga', 4, 900000, 3, 60, 'family') returning id`);
    await db.query(`insert into credit_ledger (user_id, product_id, delta, reason, balance_after, expires_at) values ($1, $2, 4, 'purchase', 4, now() + interval '60 days')`, [ids.adult, prod.id]);
    const start = await one<{ t: string }>(`select (date_trunc('day', now()) + interval '20 days 2 hours')::text t`);
    await expectErr(db.as(ids.adult, (tx) => tx.query(`select rpc_book_private($1, $2, $3, $4, 60, 1, $5, $6)`,
      [ids.adult, ids.teacher, ids.level, start.t, prod.id, [ids.kid1, ids.kid2, ids.kid8]])), "NHW_CLASS_FULL");
    await expectErr(db.as(ids.adult, (tx) => tx.query(`select rpc_book_private($1, $2, $3, $4, 60, 1, $5, $6)`,
      [ids.adult, ids.teacher, ids.level, start.t, prod.id, [ids.other]])), "NHW_FORBIDDEN");
    await db.as(ids.adult, (tx) => tx.query(`select rpc_book_private($1, $2, $3, $4, 60, 2, $5, $6)`,
      [ids.adult, ids.teacher, ids.level, start.t, prod.id, [ids.kid1, ids.kid2]]));
    const c = await one<{ id: string; capacity: number; segment: string; join_code: string | null; members: number }>(
      `select c.id, c.capacity, c.segment::text, c.join_code, (select count(*)::int from class_members m where m.class_id=c.id and m.status='active') members
         from classes c where c.private_product_id=$1`, [prod.id]);
    expect(c).toMatchObject({ capacity: 3, segment: "child", members: 3 });
    expect(c.join_code).toBeTruthy();
    expect((await one<{ n: number }>(`select credit_balance_product($1, $2) n`, [ids.adult, prod.id])).n).toBe(2);
    const pk = await db.as(ids.adult, (tx) => tx.query<{ remaining: number; max_participants: number }>(`select remaining, max_participants from rpc_my_private_packages()`));
    expect(pk.rows.find((x) => x.max_participants === 3)?.remaining).toBe(2);
  });

  it("kelas instansi: dibuat admin dengan N sesi, karyawan bergabung via kode sampai penuh", async () => {
    const sched = '[{"weekday":3,"time":"12:00","minutes":60}]';
    await expectErr(db.as(ids.adult, (tx) => tx.query(`select rpc_admin_create_private_class('X', $1, $2, 'PT X', 2, 'adult', null, $3, current_date + 3, 4)`,
      [ids.level, ids.teacher, sched])), "NHW_FORBIDDEN");
    const r = await db.as(ids.admin, (tx) => tx.query<{ id: string }>(
      `select rpc_admin_create_private_class('Tahsin PT Contoh', $1, $2, 'PT Contoh', 2, 'adult', null, $3, current_date + 3, 4, 'Invoice manual') id`,
      [ids.level, ids.teacher, sched]));
    const id = r.rows[0].id;
    const c = await one<{ status: string; join_code: string; n: number }>(
      `select status::text, join_code, (select count(*)::int from sessions s where s.class_id=c.id) n from classes c where id=$1`, [id]);
    expect(c).toMatchObject({ status: "confirmed", n: 4 });
    const info = await db.as(ids.other, (tx) => tx.query<{ client_name: string; seats_left: number }>(
      `select client_name, seats_left from rpc_private_class_by_code($1)`, [c.join_code.toLowerCase()]));
    expect(info.rows[0]).toMatchObject({ client_name: "PT Contoh", seats_left: 2 });
    await db.as(ids.other, (tx) => tx.query(`select rpc_join_private_by_code($1)`, [c.join_code]));
    await expectErr(db.as(ids.other, (tx) => tx.query(`select rpc_join_private_by_code($1)`, [c.join_code])), "NHW_ALREADY");
    await db.as(ids.finance1, (tx) => tx.query(`select rpc_join_private_by_code($1)`, [c.join_code]));
    await expectErr(db.as(ids.finance2, (tx) => tx.query(`select rpc_join_private_by_code($1)`, [c.join_code])), "NHW_CLASS_FULL");
    await expectErr(db.as(ids.finance2, (tx) => tx.query(`select rpc_join_private_by_code('SALAH123')`)), "NHW_NOT_FOUND");
  });
});

describe("Tes penempatan percakapan, retensi rekaman & peran admin (0027)", () => {
  it("intake + satu rekaman Al-Fatihah cukup; pengajar merekomendasikan kelas; rekaman lewat retensi masuk antrean hapus", async () => {
    const learner = await db.signUp("plc@x.id", { full_name: "Peserta Penempatan", birth_ym: ym(28), learning_group: "ikhwan" });
    const fatihah = await one<{ id: string }>(`select id from placement_passages where code = 'fatihah'`);
    expect(fatihah?.id).toBeTruthy();
    const t = await db.as(learner, (tx) => tx.query<{ id: string }>(`select rpc_start_placement($1) id`, [ids.program]));
    const testId = t.rows[0].id;
    await db.as(learner, (tx) => tx.query(`select rpc_save_placement_intake($1, $2)`, [testId, { pengalaman: "Pernah, masih terbata-bata", tujuan: "Bisa membaca Al-Qur'an" }]));
    await expectErr(db.as(learner, (tx) => tx.query(`select rpc_submit_placement($1)`, [testId])), "NHW_INCOMPLETE");
    await db.as(learner, (tx) => tx.query(`select rpc_save_placement_recording($1, $2, $3, 95)`, [testId, fatihah.id, `${learner}/placement/${testId}-${fatihah.id}.webm`]));
    await db.as(learner, (tx) => tx.query(`select rpc_submit_placement($1)`, [testId]));
    // Orang lain tidak bisa mengubah intake
    await expectErr(db.as(ids.other, (tx) => tx.query(`select rpc_save_placement_intake($1, '{}'::jsonb)`, [testId])), "NHW_FORBIDDEN");

    await db.as(ids.teacher, (tx) => tx.query(`select rpc_score_placement($1, $2, '{}'::jsonb, 'Makhraj perlu dilatih')`, [testId, ids.level]));
    // Kelas yang tidak terbuka / tidak sesuai level ditolak; privat diterima
    await expectErr(db.as(ids.teacher, (tx) => tx.query(`select rpc_recommend_placement_class($1, gen_random_uuid(), 'group')`, [testId])), "NHW_INVALID");
    await db.as(ids.teacher, (tx) => tx.query(`select rpc_recommend_placement_class($1, null, 'private')`, [testId]));
    expect(await one(`select recommended_format from placement_results where test_id = $1`, [testId])).toEqual({ recommended_format: "private" });
    await expectErr(db.as(learner, (tx) => tx.query(`select rpc_recommend_placement_class($1, null, 'private')`, [testId])), "NHW_FORBIDDEN");

    // Retensi: rekaman berumur > 7 hari jadi kandidat hapus; setelah ditandai tidak muncul lagi
    await db.query(`update placement_recordings set created_at = now() - interval '8 days' where test_id = $1`, [testId]);
    const cand = (await db.query<{ recording_id: string }>(`select * from svc_placement_purge_candidates(100)`)).rows.map((r) => r.recording_id);
    expect(cand.length).toBe(1);
    await expectErr(db.as(learner, (tx) => tx.query(`select svc_placement_purge_candidates(100)`)), "permission denied");
    expect(await one(`select svc_mark_placement_purged($1::uuid[]) n`, [cand])).toEqual({ n: 1 });
    expect((await db.query(`select * from svc_placement_purge_candidates(100)`)).rows.length).toBe(0);
  });

  it("admin memegang tugas keuangan & privasi; peserta tidak", async () => {
    const r = await one<{ fin: boolean; priv: boolean; any: boolean; learner: boolean }>(
      `select has_role('finance', $1) fin, has_role('privacy_admin', $1) priv,
              has_any_role(array['privacy_admin']::app_role[], $1) any, has_role('finance', $2) learner`, [ids.admin, ids.adult]);
    expect(r).toEqual({ fin: true, priv: true, any: true, learner: false });
    expect(await one(`select value from policy_settings where key = 'payment.bypass'`)).toEqual({ value: false });
  });
});
