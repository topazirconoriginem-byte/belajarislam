"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { friendlyError, type ActionState } from "@/lib/errors";

/** Tim kurikulum = admin + content_reviewer. Semua perubahan dicatat di audit log. */
const author = () => requireRole("admin", "content_reviewer");
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const opt = (fd: FormData, k: string) => str(fd, k) || null;
const ok = (message = "Tersimpan."): ActionState => ({ ok: true, message });

async function done(action: string, entity: string, id: string, meta: Record<string, unknown>, message?: string) {
  const sb = await createClient();
  await sb.rpc("log_audit", { p_action: action, p_entity: entity, p_entity_id: id, p_subject: null, p_metadata: meta });
  revalidatePath("/admin/konten");
  revalidatePath("/program");
  return ok(message);
}

// ---------------------------------------------------------------------------
// Program, level, modul, materi
// ---------------------------------------------------------------------------
export async function saveProgram(_: ActionState, fd: FormData): Promise<ActionState> {
  await author();
  const sb = await createClient();
  const id = str(fd, "id");
  const row = {
    title: str(fd, "title"), slug: str(fd, "slug").toLowerCase(), summary: opt(fd, "summary"), description: opt(fd, "description"),
    sort_order: Number(fd.get("sort_order") ?? 0),
    recitation_enabled: str(fd, "recitation_enabled") === "" ? null : str(fd, "recitation_enabled") === "true",
  };
  if (!/^[a-z0-9-]+$/.test(row.slug)) return { error: "Slug hanya huruf kecil, angka, dan tanda minus" };
  const res = id ? await sb.from("programs").update(row).eq("id", id).select("id").single() : await sb.from("programs").insert(row).select("id").single();
  if (res.error) return { error: friendlyError(res.error) };
  return done(id ? "PROGRAM_UPDATED" : "PROGRAM_CREATED", "programs", res.data.id, row, id ? "Program disimpan." : "Program dibuat sebagai draf.");
}

export async function saveLevel(_: ActionState, fd: FormData): Promise<ActionState> {
  await author();
  const sb = await createClient();
  const id = str(fd, "id");
  const row: Record<string, unknown> = {
    number: Number(fd.get("number")), title: str(fd, "title"), focus: opt(fd, "focus"), typical_learner: opt(fd, "typical_learner"),
    duration_weeks: Number(fd.get("duration_weeks") ?? 10), session_count: Number(fd.get("session_count") || 8),
    track: str(fd, "track") === "special" ? "special" : "standard",
    segment: ["child", "minor", "adult"].includes(str(fd, "segment")) ? str(fd, "segment") : null,
  };
  if (!id) row.program_id = str(fd, "program_id");
  const res = id ? await sb.from("levels").update(row).eq("id", id).select("id").single() : await sb.from("levels").insert(row).select("id").single();
  if (res.error) return { error: friendlyError(res.error) };
  // Level baru bisa langsung memakai template rubrik
  const tpl = str(fd, "template_id");
  if (!id && tpl) {
    const { error } = await sb.rpc("rpc_apply_rubric_template", { p_level: res.data.id, p_template: tpl, p_replace: true });
    if (error) return { error: friendlyError(error) };
  }
  return done(id ? "LEVEL_UPDATED" : "LEVEL_CREATED", "levels", res.data.id, row, id ? "Level disimpan." : "Level dibuat sebagai draf.");
}

/** Capaian & kriteria lulus level. `key` dipertahankan agar hasil uji yang sudah tercatat tetap terhubung. */
export async function saveLevelOutcomes(_: ActionState, fd: FormData): Promise<ActionState> {
  await author();
  const sb = await createClient();
  const id = str(fd, "level_id");
  const outcomes: Record<string, unknown>[] = [];
  const used = new Set(Array.from({ length: Number(fd.get("rows")) || 0 }, (_, i) => str(fd, `key:${i}`)).filter(Boolean));
  for (let i = 0; i < (Number(fd.get("rows")) || 0); i++) {
    const title = str(fd, `title:${i}`);
    if (!title) continue;
    const outcome = str(fd, `outcome:${i}`);
    if (!outcome) return { error: `Isi capaian untuk bidang ${title}` };
    let key = str(fd, `key:${i}`);
    if (!key) {
      const base = title.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 30) || "bidang";
      key = base;
      for (let n = 2; used.has(key); n++) key = `${base}_${n}`;
      used.add(key);
    }
    const method = str(fd, `method:${i}`);
    if (method === "target") { outcomes.push({ key, title, outcome, method, practice: false }); continue; }
    const total = Number(fd.get(`total:${i}`)), min = Number(fd.get(`min:${i}`));
    if (!Number.isInteger(total) || !Number.isInteger(min) || total < 1 || total > 100 || min < 1 || min > total) return { error: `Periksa jumlah butir uji untuk bidang ${title}` };
    outcomes.push({ key, title, outcome, method: "count", total, min, practice: method === "practice" });
  }
  const { data, error } = await sb.from("levels").update({ outcomes }).eq("id", id).select("id");
  if (error) return { error: friendlyError(error) };
  if (!data?.length) return { error: "Level tidak ditemukan" };
  return done("LEVEL_OUTCOMES_UPDATED", "levels", id, { outcomes: outcomes.length }, "Capaian disimpan.");
}

/** Template rencana sesi per level (sesi 1..N); disalin ke kelas baru dan bisa diubah per kelas. */
export async function saveLevelSessionPlan(_: ActionState, fd: FormData): Promise<ActionState> {
  await author();
  const sb = await createClient();
  const { data: planId, error } = await sb.rpc("rpc_save_level_session_plan", {
    p_level: str(fd, "level_id"), p_seq: Number(fd.get("seq")), p_title: str(fd, "title"), p_summary: opt(fd, "summary"),
    p_objectives: opt(fd, "objectives"), p_body: opt(fd, "body"), p_lessons: fd.getAll("lesson_ids").map(String),
  });
  if (error) return { error: friendlyError(error) };
  if (planId && fd.has("topics_present")) {
    const { error: tErr } = await sb.rpc("rpc_set_plan_topics", { p_scope: "level", p_plan: planId, p_topics: fd.getAll("topic_ids").map(String) });
    if (tErr) return { error: friendlyError(tErr) };
  }
  revalidatePath("/admin/konten");
  return ok(str(fd, "title") ? `Sesi ${fd.get("seq")} disimpan. Kelas baru di level ini memakai rencana ini.` : `Sesi ${fd.get("seq")} dihapus dari template.`);
}

export async function saveModule(_: ActionState, fd: FormData): Promise<ActionState> {
  await author();
  const sb = await createClient();
  const id = str(fd, "id");
  const row: Record<string, unknown> = { title: str(fd, "title"), sort_order: Number(fd.get("sort_order") ?? 0) };
  if (!id) row.level_id = str(fd, "level_id");
  const res = id ? await sb.from("modules").update(row).eq("id", id).select("id").single() : await sb.from("modules").insert(row).select("id").single();
  if (res.error) return { error: friendlyError(res.error) };
  return done(id ? "MODULE_UPDATED" : "MODULE_CREATED", "modules", res.data.id, row);
}

/** Materi hanya bisa diubah saat draf; materi terbit diubah lewat "Revisi (versi baru)" (§13.2). */
export async function saveLesson(_: ActionState, fd: FormData): Promise<ActionState> {
  await author();
  const sb = await createClient();
  const id = str(fd, "id");
  const surah = Number(fd.get("surah") || 0);
  const row: Record<string, unknown> = {
    title: str(fd, "title"), kind: str(fd, "kind"), label: str(fd, "label"), body_md: opt(fd, "body_md"),
    quran_range: surah ? { surah, from: Number(fd.get("from") || 1), to: Number(fd.get("to") || fd.get("from") || 1) } : null,
    est_minutes: Number(fd.get("est_minutes") || 7), sort_order: Number(fd.get("sort_order") ?? 0), is_required: fd.get("is_required") === "on",
  };
  if (id) {
    const { data: cur } = await sb.from("lessons").select("status").eq("id", id).single();
    if (cur && cur.status !== "draft") return { error: "Materi sedang direview/terbit. Buat revisi (versi baru) dulu untuk mengubah isinya." };
  } else row.module_id = str(fd, "module_id");
  const res = id ? await sb.from("lessons").update(row).eq("id", id).select("id").single() : await sb.from("lessons").insert(row).select("id").single();
  if (res.error) return { error: friendlyError(res.error) };
  return done(id ? "LESSON_UPDATED" : "LESSON_CREATED", "lessons", res.data.id, { title: row.title }, id ? "Materi disimpan." : "Materi dibuat sebagai draf.");
}

/** Terbit/arsip untuk program, level, modul (materi tetap lewat alur review). */
export async function setContainerStatus(_: ActionState, fd: FormData): Promise<ActionState> {
  await author();
  const table = str(fd, "table");
  if (!["programs", "levels", "modules"].includes(table)) return { error: "Tidak valid" };
  const status = str(fd, "status");
  if (!["draft", "published", "archived"].includes(status)) return { error: "Status tidak valid" };
  const sb = await createClient();
  const { error } = await sb.from(table).update({ status }).eq("id", str(fd, "id"));
  if (error) return { error: friendlyError(error) };
  return done("CONTENT_STATUS_CHANGED", table, str(fd, "id"), { status });
}

// ---------------------------------------------------------------------------
// Kompetensi & rubrik
// ---------------------------------------------------------------------------
export async function saveCompetency(_: ActionState, fd: FormData): Promise<ActionState> {
  await author();
  const sb = await createClient();
  const id = str(fd, "id");
  const descriptors = Object.fromEntries([1, 2, 3, 4].map((n) => [String(n), str(fd, `d${n}`)]).filter(([, v]) => v));
  const row: Record<string, unknown> = {
    name: str(fd, "name"), description: opt(fd, "description"), descriptors, sort_order: Number(fd.get("sort_order") ?? 0), active: fd.get("active") !== "off",
  };
  if (!id) {
    const code = str(fd, "code").toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_|_$/g, "");
    if (!code) return { error: "Kode wajib diisi (huruf kecil/angka/garis bawah)" };
    row.code = code;
  } else row.active = fd.get("active") === "on";
  const res = id ? await sb.from("competencies").update(row).eq("id", id).select("id").single() : await sb.from("competencies").insert(row).select("id").single();
  if (res.error) return { error: friendlyError(res.error) };
  return done(id ? "COMPETENCY_UPDATED" : "COMPETENCY_CREATED", "competencies", res.data.id, { name: row.name }, id ? "Kompetensi disimpan." : "Kompetensi ditambahkan.");
}

/** Rubrik level: per kompetensi → dipakai?, wajib?, skor minimum, urutan. */
export async function saveLevelRubric(_: ActionState, fd: FormData): Promise<ActionState> {
  await author();
  const sb = await createClient();
  const level = str(fd, "level_id");
  const rows = fd.getAll("competency").map(String).map((cid, i) => ({
    level_id: level, competency_id: cid, required: fd.get(`req:${cid}`) === "on",
    min_score: Math.min(4, Math.max(1, Number(fd.get(`min:${cid}`) || 3))), sort_order: i,
  }));
  const { error: dErr } = await sb.from("level_competencies").delete().eq("level_id", level);
  if (dErr) return { error: friendlyError(dErr) };
  if (rows.length) {
    const { error } = await sb.from("level_competencies").insert(rows);
    if (error) return { error: friendlyError(error) };
  }
  return done("LEVEL_RUBRIC_UPDATED", "levels", level, { items: rows.length }, `Rubrik disimpan (${rows.length} kompetensi).`);
}

export async function applyTemplate(_: ActionState, fd: FormData): Promise<ActionState> {
  await author();
  const sb = await createClient();
  const { data, error } = await sb.rpc("rpc_apply_rubric_template", { p_level: str(fd, "level_id"), p_template: str(fd, "template_id"), p_replace: fd.get("mode") !== "merge" });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/admin/konten");
  return ok(`Template diterapkan (${data} kompetensi).`);
}

export async function saveRubricAsTemplate(_: ActionState, fd: FormData): Promise<ActionState> {
  await author();
  const sb = await createClient();
  const { error } = await sb.rpc("rpc_save_level_rubric_as_template", { p_level: str(fd, "level_id"), p_name: str(fd, "name"), p_description: opt(fd, "description") });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/admin/konten");
  return ok("Disimpan sebagai template baru.");
}

/** Buat/ubah template rubrik dari daftar kompetensi yang dicentang. */
export async function saveTemplate(_: ActionState, fd: FormData): Promise<ActionState> {
  const v = await author();
  const sb = await createClient();
  const id = str(fd, "id");
  const head = { name: str(fd, "name"), description: opt(fd, "description") };
  if (!head.name) return { error: "Nama template wajib diisi" };
  const items = fd.getAll("competency").map(String);
  if (!items.length) return { error: "Pilih minimal satu kompetensi" };
  const res = id ? await sb.from("rubric_templates").update(head).eq("id", id).select("id").maybeSingle()
                 : await sb.from("rubric_templates").insert({ ...head, created_by: v.userId }).select("id").single();
  if (res.error) return { error: friendlyError(res.error) };
  if (!res.data) return { error: "Template bawaan hanya dapat diubah super admin. Gunakan \"Duplikat\" untuk membuat versi sendiri." };
  const tid = res.data.id;
  await sb.from("rubric_template_items").delete().eq("template_id", tid);
  const { error } = await sb.from("rubric_template_items").insert(items.map((cid, i) => ({
    template_id: tid, competency_id: cid, required: fd.get(`req:${cid}`) === "on",
    min_score: Math.min(4, Math.max(1, Number(fd.get(`min:${cid}`) || 3))), sort_order: i,
  })));
  if (error) return { error: friendlyError(error) };
  return done(id ? "RUBRIC_TEMPLATE_UPDATED" : "RUBRIC_TEMPLATE_CREATED", "rubric_templates", tid, { items: items.length }, "Template disimpan.");
}

export async function duplicateTemplate(_: ActionState, fd: FormData): Promise<ActionState> {
  const v = await author();
  const sb = await createClient();
  const src = str(fd, "id");
  const { data: t } = await sb.from("rubric_templates").select("name, description, rubric_template_items(competency_id, required, min_score, sort_order)").eq("id", src).single();
  if (!t) return { error: "Template tidak ditemukan" };
  const { data: n, error } = await sb.from("rubric_templates").insert({ name: `${t.name} (salinan)`, description: t.description, created_by: v.userId }).select("id").single();
  if (error) return { error: friendlyError(error) };
  const items = (t.rubric_template_items as { competency_id: string; required: boolean; min_score: number; sort_order: number }[]).map((i) => ({ ...i, template_id: n.id }));
  if (items.length) await sb.from("rubric_template_items").insert(items);
  return done("RUBRIC_TEMPLATE_CREATED", "rubric_templates", n.id, { from: src }, "Template diduplikat — silakan ubah salinannya.");
}

export async function deleteTemplate(_: ActionState, fd: FormData): Promise<ActionState> {
  await author();
  const sb = await createClient();
  const { data, error } = await sb.from("rubric_templates").delete().eq("id", str(fd, "id")).select("id");
  if (error) return { error: friendlyError(error) };
  if (!data?.length) return { error: "Template bawaan tidak dapat dihapus" };
  return done("RUBRIC_TEMPLATE_DELETED", "rubric_templates", str(fd, "id"), {}, "Template dihapus.");
}

// ---------------------------------------------------------------------------
// Silabus (syllabus_topics) — tim kurikulum
// ---------------------------------------------------------------------------
export async function saveTopic(_: ActionState, fd: FormData): Promise<ActionState> {
  await author();
  const sb = await createClient();
  const id = str(fd, "id");
  const depth = Object.fromEntries(["child", "minor", "adult"].map((k) => [k, str(fd, `depth:${k}`)]).filter(([, v]) => v));
  const row: Record<string, unknown> = {
    title: str(fd, "title"), sort_order: Number(fd.get("sort_order") ?? 0),
    segments: fd.getAll("segments").map(String).filter((x) => ["child", "minor", "adult"].includes(x)),
  };
  if (fd.has("depth:child")) row.depth_note = depth;
  if (id) row.active = fd.get("active") === "on";
  else {
    const parentId = str(fd, "parent_id");
    const slug = str(fd, "slug").toLowerCase();
    if (!/^[a-z0-9_]+$/.test(slug)) return { error: "Kode hanya huruf kecil, angka, dan garis bawah" };
    const { data: parent } = await sb.from("syllabus_topics").select("code").eq("id", parentId).single();
    if (!parent) return { error: "Induk tidak ditemukan" };
    const type = str(fd, "node_type");
    Object.assign(row, { parent_id: parentId, code: `${parent.code}.${slug}`, node_type: ["component", "subcomponent", "topic"].includes(type) ? type : "topic" });
  }
  const res = id ? await sb.from("syllabus_topics").update(row).eq("id", id).select("id").single() : await sb.from("syllabus_topics").insert(row).select("id").single();
  if (res.error) return { error: friendlyError(res.error) };
  revalidatePath("/");
  return done(id ? "SYLLABUS_TOPIC_UPDATED" : "SYLLABUS_TOPIC_CREATED", "syllabus_topics", res.data.id, { title: row.title }, id ? "Topik disimpan." : "Topik ditambahkan.");
}

export async function deleteTopic(_: ActionState, fd: FormData): Promise<ActionState> {
  await author();
  const sb = await createClient();
  const { data, error } = await sb.from("syllabus_topics").delete().eq("id", str(fd, "id")).select("id");
  if (error) return { error: friendlyError(error) };
  if (!data?.length) return { error: "Topik tidak ditemukan" };
  return done("SYLLABUS_TOPIC_DELETED", "syllabus_topics", str(fd, "id"), {}, "Topik dihapus.");
}

/** Peninjau akhir menandai teks & sumber doa hafalan sudah diperiksa (label "menunggu tinjauan" hilang). */
export async function reviewMemoText(_: ActionState, fd: FormData): Promise<ActionState> {
  const v = await requireRole("content_reviewer");
  const sb = await createClient();
  const id = str(fd, "id");
  const { error } = await sb.from("memorization_items").update({ text_reviewed_by: v.userId, text_reviewed_at: new Date().toISOString() }).eq("id", id);
  if (error) return { error: friendlyError(error) };
  return done("MEMORIZATION_TEXT_REVIEWED", "memorization_items", id, {}, "Teks ditandai sudah ditinjau.");
}
