import { LEAGUE_ID } from "./leagueInfo";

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

// Maps entry_id -> pick position (1-based) and player taken in round 1 of
// the snake draft. Round 1 order is what people mean by "draft order" -
// later rounds reverse direction each time, so a round-3 index doesn't tell
// you where someone picked overall. Empty until the league's draft actually
// takes place.
export async function getDraftOrder(): Promise<Map<number, DraftOrderEntry>> {
  // Every caller already treats a missing entry as "TBD" (lib/h2h.ts's
  // draft?.position ?? null / firstPick null-coalescing) - an upstream
  // hiccup degrading to an empty map is exactly that same, already-
  // handled state, not a new failure mode. This is purely a nice-to-have
  // tooltip detail, not worth taking the whole page down over.
  try {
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
  } catch (err) {
    console.error("Failed to fetch draft order, degrading to empty:", err);
    return new Map();
  }
}
