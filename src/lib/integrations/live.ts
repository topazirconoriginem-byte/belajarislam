import "server-only";

/**
 * Lapisan abstraksi penyedia sesi live (FR-LIVE-01). Fase awal: link dimasukkan manual oleh
 * admin/pengajar (FR-LIVE-02 P0). Zoom API (P1) cukup menambah provider dengan createMeeting.
 * Pengaturan wajib (FR-LIVE-09): waiting room, share layar host saja, chat privat nonaktif untuk remaja.
 */
export interface LiveProvider {
  name: string;
  createMeeting?(input: { topic: string; startAt: Date; minutes: number; minorClass: boolean }): Promise<{
    joinUrl: string;
    hostUrl: string;
    ref: string;
  }>;
}

export const zoomRequiredSettings = (minorClass: boolean) => ({
  waiting_room: true,
  screen_sharing: "host_only",
  private_chat: !minorClass,
  join_before_host: false,
});

export const manualProvider: LiveProvider = { name: "manual" };

export function getLiveProvider(): LiveProvider {
  return manualProvider;
}
