import { LEAGUE_ID } from "./leagueInfo";
import { withStaleFallback } from "./staleCache";

type DraftChoice = {
  entry: number;
  round: number;
  index: number;
  element: number;
};

export type DraftOrderEntry = {
  position: number; // 1-based pick order
  firstPickElementId: number;
};

async function fetchDraftOrder(): Promise<Map<number, DraftOrderEntry>> {
  const res = await fetch(
    `https://draft.premierleague.com/api/draft/${LEAGUE_ID}/choices`,
    { next: { revalidate: 300 } },
  );
  if (!res.ok) {
    throw new Error(`Failed to fetch draft choices: ${res.status}`);
  }
  const data = await res.json();
  const choices = (data.choices ?? []) as DraftChoice[];

  const firstRound = choices
    .filter((choice) => choice.round === 1)
    .sort((a, b) => a.index - b.index);

  return new Map(
    firstRound.map((choice, i) => [
      choice.entry,
      { position: i + 1, firstPickElementId: choice.element },
    ]),
  );
}

const getDraftOrderWithFallback = withStaleFallback("getDraftOrder", fetchDraftOrder);

// Maps entry_id -> pick position (1-based) and player taken in round 1 of
// the snake draft. Round 1 order is what people mean by "draft order" -
// later rounds reverse direction each time, so a round-3 index doesn't tell
// you where someone picked overall. Empty until the league's draft actually
// takes place.
//
// Every caller already treats a missing entry as "TBD" (lib/h2h.ts's
// draft?.position ?? null / firstPick null-coalescing) - degrading to an
// empty map here is exactly that same, already-handled state. That only
// happens now if this has *never* succeeded on this instance -
// withStaleFallback above already serves the last good result for any
// failure after a prior success.
export async function getDraftOrder(): Promise<Map<number, DraftOrderEntry>> {
  try {
    return await getDraftOrderWithFallback();
  } catch (err) {
    console.error("Failed to fetch draft order and no cached data available, degrading to empty:", err);
    return new Map();
  }
}
