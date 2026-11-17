import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { MfaClient } from "./mfa-client";

/** FR-ACC-09: staf wajib TOTP sebelum mengakses area staf. */
export default async function MfaPage({ searchParams }: PageProps<"/mfa">) {
  const v = await getViewer();
  if (!v) redirect("/masuk");
  const sp = await searchParams;
  const next = typeof sp.next === "string" && sp.next.startsWith("/") ? sp.next : "/admin";
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Verifikasi dua langkah</h1>
      <p className="text-sm text-muted">Akun staf wajib menggunakan aplikasi autentikator (Google Authenticator, Authy, 1Password, dll.).</p>
      <MfaClient next={next} />
    </div>
  );
}
