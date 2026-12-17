import Link from "next/link";
import { Suspense } from "react";
import { getViewer } from "@/lib/auth";
import { idr } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { getTrialOffer } from "@/lib/trial";
import { buttonClass, type BtnVariant } from "./ui";

type Props = { variant?: BtnVariant; className?: string };

/** Tombol trial: harga dari database; pengunjung baru diarahkan mendaftar, lalu dashboard membuka trial. */
async function Live({ variant = "cta", className }: Props) {
  const [v, offer] = await Promise.all([getViewer(), createClient().then(getTrialOffer)]);
  if (!offer) return <Link href={v ? "/program" : "/daftar"} className={buttonClass(variant, className)}>{v ? "Pilih kelas" : "Daftar"}</Link>;
  return <Link href={v ? "/belajar/trial" : "/daftar"} className={buttonClass(variant, className)}>Pesan trial{offer.price_idr > 0 && ` · ${idr(offer.price_idr)}`}</Link>;
}

export function TrialCta(props: Props) {
  return <Suspense fallback={<Link href="/daftar" className={buttonClass(props.variant ?? "cta", props.className)}>Pesan trial</Link>}><Live {...props} /></Suspense>;
}

/** Lama trial untuk disisipkan di kalimat: "trial 30 menit". */
async function Minutes() {
  const offer = await getTrialOffer(await createClient());
  return offer ? <>{offer.minutes} menit</> : <>singkat</>;
}
export const TrialLength = () => <Suspense fallback="singkat"><Minutes /></Suspense>;
