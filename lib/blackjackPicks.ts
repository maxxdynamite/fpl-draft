import Papa from "papaparse";
import { fetchSheetCsv } from "./sheets";

export type BlackjackPicks = {
  entryId: number;
  playerIds: number[]; // always length 4 once submitted
  updatedAt: string;
};

// Reads the BlackjackPicks tab - the only *written-to* sheet in this app,
// via app/api/blackjack/picks/route.ts. Same public-CSV read pattern as
// every other sheet-backed source (see lib/sheets.ts), but always fresh
// (no cache): the picks page redirects back to the leaderboard right
// after a save, so anything less than "always fresh" here means a user
// can land back on their own just-saved picks and see them missing.
export async function getBlackjackPicks(): Promise<BlackjackPicks[]> {
  const csv = await fetchSheetCsv("BlackjackPicks", 0);

  const { data } = Papa.parse<Record<string, string>>(csv, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (header) => header.trim(),
  });

  return data
    .filter((row) => row.entry_id)
    .map((row) => ({
      entryId: Number(row.entry_id),
      playerIds: [
        row.player_id_1,
        row.player_id_2,
        row.player_id_3,
        row.player_id_4,
      ]
        .filter(Boolean)
        .map(Number),
      updatedAt: row.updated_at,
    }));
}

export type BlackjackPickRequestStatus = "pending" | "approved" | "denied";

export type BlackjackPickRequest = {
  entryId: number;
  playerIds: number[];
  requestedAt: string;
  status: BlackjackPickRequestStatus;
  decidedAt: string | null;
};

// BlackjackPickRequests - the pending-approval queue in front of
// BlackjackPicks (see scripts/create-blackjack-requests-sheet.mjs for the
// one-time tab setup). Every submission lands here first, not directly
// in BlackjackPicks - only a manual approve (app/api/blackjack/picks/
// decide/route.ts) copies a request's playerIds into the live sheet.
// Same always-fresh reasoning as getBlackjackPicks(): a just-submitted
// request needs to show up on /recap immediately, not after a cache
// window.
export async function getBlackjackPickRequests(): Promise<BlackjackPickRequest[]> {
  const csv = await fetchSheetCsv("BlackjackPickRequests", 0);

  const { data } = Papa.parse<Record<string, string>>(csv, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (header) => header.trim(),
  });

  return data
    .filter((row) => row.entry_id)
    .map((row) => ({
      entryId: Number(row.entry_id),
      playerIds: [
        row.player_id_1,
        row.player_id_2,
        row.player_id_3,
        row.player_id_4,
      ]
        .filter(Boolean)
        .map(Number),
      requestedAt: row.requested_at,
      status: (row.status || "pending") as BlackjackPickRequestStatus,
      decidedAt: row.decided_at || null,
    }));
}
