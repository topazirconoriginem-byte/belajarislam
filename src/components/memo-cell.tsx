"use client";
import { useState, useTransition } from "react";
import { setMemorization } from "@/app/(app)/hafalan-actions";
import { MEMO_LABEL, MEMO_STATUS, type MemoStatus } from "@/lib/syllabus";
import { cx } from "./ui";

const tone: Record<MemoStatus, string> = {
  belum: "border-line bg-surface", proses: "border-warn/50 bg-warn-soft", lancar: "border-ok/50 bg-ok-soft", mutqin: "border-ok bg-ok-soft font-semibold",
};

/** Sel matriks hafalan untuk pengajar: ubah status langsung (lancar/mutqin tercatat sebagai verifikasi pengajar). */
export function MemoCell({ learnerId, itemId, status, label }: { learnerId: string; itemId: string; status: MemoStatus; label: string }) {
  const [value, setValue] = useState<MemoStatus>(status);
  const [err, setErr] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <span className="inline-flex flex-col">
      <select aria-label={label} value={value} disabled={pending} title={err}
        className={cx("min-h-9 rounded-lg border px-1.5 text-xs", tone[value], err && "ring-2 ring-danger")}
        onChange={(e) => {
          const next = e.target.value as MemoStatus;
          const prev = value;
          setValue(next);
          start(async () => {
            const r = await setMemorization(learnerId, itemId, next);
            if (r) { setErr(r); setValue(prev); } else setErr(undefined);
          });
        }}>
        {MEMO_STATUS.map((s) => <option key={s} value={s}>{MEMO_LABEL[s]}</option>)}
      </select>
      {err && <span role="alert" className="max-w-28 text-[0.65rem] text-danger">{err}</span>}
    </span>
  );
}
