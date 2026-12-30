import Link from "next/link";
import { cache, Suspense, type ReactNode } from "react";
import { getViewer } from "@/lib/auth";
import { idr } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { getTrialOffer } from "@/lib/trial";
import { buttonClass, type BtnVariant } from "./ui";

type Props = { variant?: BtnVariant; className?: string };

/** Penawaran trial, sekali baca per permintaan. `null` = trial ditutup admin atau belum tersedia. */
export const currentTrial = cache(async () => getTrialOffer(await createClient()));

/** Tombol trial: harga dari database; pengunjung baru diarahkan mendaftar, lalu dashboard membuka trial. */
async function Live({ variant = "cta", className }: Props) {
  const [v, offer] = await Promise.all([getViewer(), currentTrial()]);
  if (!offer) return <Link href={v ? "/program" : "/daftar"} className={buttonClass(variant, className)}>{v ? "Pilih kelas" : "Buat akun"}</Link>;
  return <Link href={v ? "/belajar/trial" : "/daftar"} className={buttonClass(variant, className)}>Pesan trial{offer.price_idr > 0 && ` ${idr(offer.price_idr)}`}</Link>;
}

export function TrialCta(props: Props) {
  return <Suspense fallback={<Link href="/daftar" className={buttonClass(props.variant ?? "cta", props.className)}>Buat akun</Link>}><Live {...props} /></Suspense>;
}

async function Gate({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  return (await currentTrial()) ? children : fallback;
}
/** Isi yang menjanjikan trial: hanya tampil bila trial memang bisa dipesan. */
export function IfTrial({ children, fallback = null }: { children: ReactNode; fallback?: ReactNode }) {
  return <Suspense fallback={fallback}><Gate fallback={fallback}>{children}</Gate></Suspense>;
}

/** Lama trial untuk disisipkan di kalimat: "trial 30 menit". Pakai di dalam `IfTrial`. */
export async function TrialLength() {
  const offer = await currentTrial();
  return offer ? <>{offer.minutes} menit</> : <>singkat</>;
}
