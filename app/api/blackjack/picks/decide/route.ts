import { NextResponse } from "next/server";
import { upsertRowByKey, appendRow } from "@/lib/googleSheetsClient";
import { getPlayersData } from "@/lib/players";
import { getBlackjackPicks, getBlackjackPickRequests } from "@/lib/blackjackPicks";

const REQUESTS_SHEET = "BlackjackPickRequests";
const PICKS_SHEET = "BlackjackPicks";
const SWAP_FEES_SHEET = "BlackjackSwapFees";
const REQUIRED_PICKS = 4;

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const entryId = Number(body.entryId);
    const action = body.action;

    if (!entryId || (action !== "approve" && action !== "deny")) {
      return NextResponse.json({ error: "Malformed request." }, { status: 400 });
    }

    const requests = await getBlackjackPickRequests();
    const pending = requests.find((r) => r.entryId === entryId && r.status === "pending");
    if (!pending) {
      return NextResponse.json(
        { error: "No pending request found for this manager." },
        { status: 400 },
      );
    }

    if (action === "deny") {
      await upsertRowByKey(REQUESTS_SHEET, "A:H", entryId, [
        entryId,
        ...pending.playerIds,
        pending.requestedAt,
        "denied",
        new Date().toISOString(),
      ]);
      return NextResponse.json({ success: true });
    }

    // action === "approve" - re-check the 0-goal swap rule against
    // *current* data, not whatever was true when the request was
    // submitted (see app/api/blackjack/picks/route.ts's own comment on
    // why this can't just trust the original request).
    const [{ players }, livePicks] = await Promise.all([
      getPlayersData(),
      getBlackjackPicks(),
    ]);
    const playersById = new Map(players.map((p) => [p.id, p]));
    const existing = livePicks.find((p) => p.entryId === entryId);

    // removed[i] <-> added[i] isn't a meaningful pairing (which outgoing
    // player "became" which incoming one is arbitrary), but both arrays
    // are always the same length by construction (4 picks in, 4 picks
    // out), so zipping them is enough to log one fee row per player
    // actually swapped - that's what "per change" is billed on, not per
    // approval event.
    const removed = existing?.playerIds.filter((id) => !pending.playerIds.includes(id)) ?? [];
    const added = pending.playerIds.filter((id) => !(existing?.playerIds.includes(id) ?? false));
    const isSwap = existing?.playerIds.length === REQUIRED_PICKS;

    if (isSwap) {
      for (const id of [...removed, ...added]) {
        const player = playersById.get(id);
        if (!player || player.goals !== 0) {
          return NextResponse.json(
            {
              error: `Can no longer approve this swap - ${player?.name ?? "a player"} now has ${player?.goals ?? "unknown"} goals this season. Deny it and ask for a new request.`,
            },
            { status: 400 },
          );
        }
      }
    }

    await upsertRowByKey(PICKS_SHEET, "A:F", entryId, [
      entryId,
      ...pending.playerIds,
      new Date().toISOString(),
    ]);
    await upsertRowByKey(REQUESTS_SHEET, "A:H", entryId, [
      entryId,
      ...pending.playerIds,
      pending.requestedAt,
      "approved",
      new Date().toISOString(),
    ]);

    // One £5 fee per player actually swapped (lib/blackjackPicks.ts's
    // SWAP_FEE), logged only now that the swap's genuinely approved and
    // live - a denied request never reaches here, so never gets billed.
    // A first-ever submission (isSwap false) logs nothing; there's
    // nothing being replaced.
    if (isSwap) {
      const decidedAt = new Date().toISOString();
      for (let i = 0; i < removed.length; i++) {
        await appendRow(SWAP_FEES_SHEET, "A:D", [entryId, removed[i], added[i], decidedAt]);
      }
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Failed to decide Blackjack pick request:", err);
    return NextResponse.json(
      { error: "Something went wrong. Try again." },
      { status: 500 },
    );
  }
}
