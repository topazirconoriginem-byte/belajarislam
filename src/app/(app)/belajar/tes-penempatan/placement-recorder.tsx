"use client";
import { useRouter } from "next/navigation";
import { Recorder } from "@/components/recorder";
import { savePlacementRecording } from "../actions";

export function PlacementRecorder({ testId, passageId, objectPath }: { testId: string; passageId: string; objectPath: string }) {
  const router = useRouter();
  return (
    <Recorder objectPath={objectPath} maxSeconds={120} submitLabel="Simpan rekaman" onUploaded={async (r) => {
      const err = await savePlacementRecording(testId, passageId, r.path, r.duration);
      if (!err) router.refresh();
      return err;
    }} />
  );
}
