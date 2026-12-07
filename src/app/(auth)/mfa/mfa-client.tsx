"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button, Field, inputClass, Notice } from "@/components/ui";

export function MfaClient({ next }: { next: string }) {
  const sb = createClient();
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await sb.auth.mfa.listFactors();
      const verified = data?.totp?.find((f) => f.status === "verified");
      if (verified) return setFactorId(verified.id);
      // bersihkan faktor setengah jadi, lalu daftarkan baru
      for (const f of data?.all ?? []) if (f.status !== "verified") await sb.auth.mfa.unenroll({ factorId: f.id });
      const { data: en, error: e } = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: `ilmuone ${new Date().toISOString()}` });
      if (e) return setError(e.message);
      setFactorId(en.id);
      setQr(en.totp.qr_code);
      setSecret(en.totp.secret);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function verify() {
    if (!factorId) return;
    setBusy(true);
    setError(null);
    const { error: e } = await sb.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
    setBusy(false);
    if (e) return setError("Kode salah atau kedaluwarsa.");
    window.location.assign(next);
  }

  return (
    <div className="space-y-4">
      {error && <Notice tone="danger">{error}</Notice>}
      {qr && (
        <div className="space-y-2">
          <p className="text-sm">Pindai kode QR ini dengan aplikasi autentikator:</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="Kode QR TOTP" className="h-48 w-48 rounded-xl bg-white p-2" />
          {secret && (
            <details className="text-sm">
              <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-brand">Tidak bisa memindai? Masukkan kode manual</summary>
              <p className="mt-1 text-muted">Di aplikasi autentikator pilih &ldquo;masukkan kunci&rdquo;, lalu ketik:</p>
              <code data-testid="totp-secret" className="mt-2 block break-all rounded-xl bg-brand-soft px-3 py-2 font-mono text-base tracking-wider">{secret.replace(/(.{4})/g, "$1 ").trim()}</code>
            </details>
          )}
        </div>
      )}
      <Field label="Kode 6 digit">
        <input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={6} className={inputClass} />
      </Field>
      <Button variant="cta" onClick={verify} disabled={busy || code.length < 6} className="w-full">{busy ? "Memverifikasi…" : "Verifikasi"}</Button>
    </div>
  );
}
