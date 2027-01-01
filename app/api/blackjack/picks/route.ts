import { NextResponse } from "next/server";
import { upsertRowByKey } from "@/lib/googleSheetsClient";
import { getManagers } from "@/lib/managers";
import { getPlayersData } from "@/lib/players";
import { getBlackjackPicks } from "@/lib/blackjackPicks";
import { isPickingWindowOpen } from "@/lib/pickingWindow";

const SHEET_NAME = "BlackjackPickRequests";
const REQUIRED_PICKS = 4;

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const entryId = Number(body.entryId);
    const playerIds: number[] = Array.isArray(body.playerIds)
      ? body.playerIds.map(Number)
      : [];
    const uniqueIds = new Set(playerIds);

    if (
      !entryId ||
      playerIds.length !== REQUIRED_PICKS ||
      uniqueIds.size !== REQUIRED_PICKS
    ) {
      return NextResponse.json(
        { error: `Pick exactly ${REQUIRED_PICKS} different players.` },
        { status: 400 },
      );
    }

    const [managers, { players, seasonStartTime }, livePicks] = await Promise.all([
      getManagers(),
      getPlayersData(),
      getBlackjackPicks(),
    ]);

    if (!managers.some((m) => m.entryId === entryId)) {
      return NextResponse.json(
        { error: "Unrecognised participant." },
        { status: 400 },
      );
    }
    const playersById = new Map(players.map((p) => [p.id, p]));
    if (!playerIds.every((id) => playersById.has(id))) {
      return NextResponse.json(
        { error: "One or more players weren't recognised." },
        { status: 400 },
      );
    }

    if (!isPickingWindowOpen(seasonStartTime)) {
      return NextResponse.json(
        {
          error:
            "Picks are locked right now. They reopen during the January transfer window.",
        },
        { status: 403 },
      );
    }

    // Only a genuine swap (the manager already has 4 live, approved
    // picks) is subject to the 0-goal rule - a first-ever submission
    // isn't replacing anything. Re-run on approval too (app/api/
    // blackjack/picks/decide/route.ts) since goals can change in the gap
    // between requesting and approving.
    const existing = livePicks.find((p) => p.entryId === entryId);
    if (existing && existing.playerIds.length === REQUIRED_PICKS) {
      const removed = existing.playerIds.filter((id) => !playerIds.includes(id));
      const added = playerIds.filter((id) => !existing.playerIds.includes(id));
      for (const id of [...removed, ...added]) {
        const player = playersById.get(id)!;
        if (player.goals !== 0) {
          return NextResponse.json(
            {
              error: `Can't swap ${removed.includes(id) ? "out" : "in"} ${player.name} (${player.goals} goal${player.goals === 1 ? "" : "s"} this season) - only 0-goal players can be swapped.`,
            },
            { status: 400 },
          );
        }
      }
    }

    await upsertRowByKey(SHEET_NAME, "A:H", entryId, [
      entryId,
      ...playerIds,
      new Date().toISOString(),
      "pending",
      "",
    ]);

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Failed to save Blackjack pick request:", err);
    return NextResponse.json(
      { error: "Something went wrong saving your picks. Try again." },
      { status: 500 },
    );
  }
}
