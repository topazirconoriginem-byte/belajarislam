"use client";
import Link from "next/link";
import { useState } from "react";
import { Recorder } from "@/components/recorder";
import { finalizeSubmission } from "../../actions";

export function SubmissionRecorder({ submissionId, objectPath, maxSeconds, classId }: { submissionId: string; objectPath: string; maxSeconds: number; classId: string }) {
  const [sent, setSent] = useState(false);
  return (
    <>
      <Recorder objectPath={objectPath} maxSeconds={maxSeconds} onUploaded={async (r) => {
        const err = await finalizeSubmission(submissionId, r.path, r.mime, r.duration);
        if (!err) setSent(true);
        return err;
      }} />
      {sent && <Link href={`/belajar/kelas/${classId}`} className="block text-center text-brand underline">Kembali ke kelas</Link>}
    </>
  );
}
