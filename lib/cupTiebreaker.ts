// The real tiebreak rule is individual-player countback - whoever has the
// higher single top-scoring player wins, then the 2nd-highest, and so on -
// but this can't be computed automatically with confidence: the FPL Draft
// public API's per-gameweek picks endpoint
// (draft.premierleague.com/api/entry/{id}/event/{event}) doesn't reliably
// expose which 11 of a squad's 15 picks actually started that gameweek -
// no captain is ever flagged and every pick's multiplier reads 1
// regardless of bench/starting status. A manual check (confirmed 2026-12-04
// against m710, GW13: Kinder Mbeumo 31-31 Burt's Bandicoots, both with a
// player on 9+, but only Burt's with a 2nd on 8+) put the real starting-XI
// sum at neither side of a naive position-based guess, so this is a real
// data gap, not laziness - a manual override per match is the honest fix.
//
// Default (no override recorded): the higher seed (lower seed number)
// advances on a tied score - a placeholder, not a real tiebreak rule.
//
// To record a real countback result by hand: add a line below keyed by
// the match's own id (e.g. "m710"), "a" if the match's first slot (its
// lower seed) should win, "b" for its second (higher seed) - check
// components/CupBracket.tsx's EDGES or the live bracket itself for which
// match id is which pairing.
const MATCH_TIE_OVERRIDES: Record<string, "a" | "b"> = {
  // GW13 R1: Kinder Mbeumo (seed 7) 31-31 Burt's Bandicoots (seed 10) -
  // individual-player countback puts Burt's Bandicoots through (both had
  // a 9+ point player, but only Burt's had a second on 8+), confirmed by
  // hand against the FPL Draft site, 2026-12-04.
  m710: "b",
};

export function resolveMatchTie(matchId: string, seedA: number, seedB: number): "a" | "b" {
  const override = MATCH_TIE_OVERRIDES[matchId];
  if (override) return override;
  return seedA < seedB ? "a" : "b";
}
