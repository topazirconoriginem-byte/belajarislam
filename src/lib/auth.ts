import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { FAMILY_ENABLED } from "@/lib/features";
import { createClient } from "@/lib/supabase/server";

export type AppRole =
  | "learner" | "guardian" | "teacher" | "musyrif" | "content_reviewer"
  | "admin" | "finance" | "privacy_admin" | "super_admin";

export type Profile = {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  phone_verified_at: string | null;
  birth_year_month: string | null;
  account_type: "adult" | "minor" | "guardian" | "staff";
  learning_group: "ikhwan" | "akhwat" | null;
  timezone: string;
  status: "pending_guardian" | "active" | "suspended" | "deactivated";
};

export type Viewer = { userId: string; profile: Profile; roles: AppRole[]; aal: string | undefined };

/** Pengguna saat ini (di-cache per request). Null bila belum masuk. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  const [{ data: profile }, { data: roles }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", claims.sub).single(),
    supabase.from("user_roles").select("role").eq("user_id", claims.sub),
  ]);
  if (!profile) return null;
  return {
    userId: claims.sub,
    profile: profile as Profile,
    // Peran wali diabaikan di UI selama layanan keluarga nonaktif (data & RLS tidak berubah)
    roles: (roles ?? []).map((r) => r.role as AppRole).filter((r) => FAMILY_ENABLED || r !== "guardian"),
    aal: claims.aal as string | undefined,
  };
});

/** Admin/super_admin otomatis memegang tugas keuangan & privasi (digabung, migrasi 0027) — sama dengan has_role di SQL. */
const ADMIN_IMPLIES: AppRole[] = ["admin", "finance", "privacy_admin"];
export const hasRole = (v: Viewer, ...roles: AppRole[]) =>
  v.roles.some((r) => roles.includes(r))
  || (roles.some((r) => ADMIN_IMPLIES.includes(r)) && v.roles.some((r) => r === "admin" || r === "super_admin"));

/** Wajib masuk; arahkan ke onboarding bila profil belum lengkap. */
export async function requireViewer(opts: { allowIncomplete?: boolean } = {}): Promise<Viewer> {
  const v = await getViewer();
  if (!v) redirect("/masuk");
  if (!opts.allowIncomplete && (!v.profile.birth_year_month || !v.profile.learning_group)) redirect("/onboarding");
  return v;
}

const STAFF_MFA_ROLES: AppRole[] = ["admin", "finance", "musyrif", "privacy_admin", "super_admin"];

/** Wajib salah satu peran. Staf ber-MFA wajib sesi aal2 (FR-ACC-09). */
export async function requireRole(...roles: AppRole[]): Promise<Viewer> {
  const v = await requireViewer();
  if (!hasRole(v, ...roles)) redirect("/belajar?err=forbidden");
  if (roles.some((r) => STAFF_MFA_ROLES.includes(r)) && hasRole(v, ...STAFF_MFA_ROLES) && v.aal !== "aal2") redirect("/mfa");
  return v;
}

export function homeFor(v: Viewer): string {
  if (hasRole(v, "admin")) return "/admin";
  if (hasRole(v, "musyrif")) return "/musyrif";
  if (hasRole(v, "teacher")) return "/pengajar";
  if (hasRole(v, "finance")) return "/admin/keuangan";
  if (hasRole(v, "privacy_admin")) return "/privasi/admin";
  if (hasRole(v, "guardian") && !hasRole(v, "learner")) return "/wali";
  return "/belajar";
}
