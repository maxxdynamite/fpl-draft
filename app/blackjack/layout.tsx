import { getPlayersData } from "@/lib/players";
import { isPickingWindowOpen } from "@/lib/pickingWindow";
import { getLiveGameweek, computeGameweekStatus } from "@/lib/liveGwScores";
import { effectiveGameweek } from "@/lib/blackjack";
import { GameweekStatusLabel, type GameweekStatus } from "@/components/GameweekStatusLabel";
import { GameweekHeading } from "@/components/GameweekHeading";
import { BlackjackHeaderAction } from "@/components/BlackjackHeaderAction";

export default async function BlackjackLayout({ children }: LayoutProps<"/blackjack">) {
  // Real Premier League calendar, same source the pace logic itself uses
  // (lib/blackjack.ts) - not the Draft section's own gameweek tracker,
  // which is a separate, out-of-sync competition schedule. Falls back to
  // Gameweek 1 pre-season (currentGameweek is 0 before a ball's kicked),
  // same convention as the Draft layout's own pre-season fallback.
  const [{ currentGameweek, seasonStartTime }, liveGameweek] = await Promise.all([
    getPlayersData(),
    getLiveGameweek(),
  ]);
  const pickingWindowOpen = isPickingWindowOpen(seasonStartTime);
  // Same effective-gameweek reasoning as lib/blackjack.ts's own leaderboard
  // computation (see effectiveGameweek's comment there) - otherwise this
  // header could read "Gameweek 3" while the pace ladder below it has
  // already moved on to treating GW4 as current.
  const gameweek = effectiveGameweek(currentGameweek, liveGameweek);
  const gameweekNumber = gameweek > 0 ? gameweek : 1;
  // See computeGameweekStatus's own comment (lib/liveGwScores.ts) for why
  // this - not lib/plGameweekStatus.ts's classic-FPL-API equivalent - is
  // what every section's status pill is built from.
  const status: GameweekStatus | null = computeGameweekStatus(liveGameweek, null);

  return (
    <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-3 sm:pt-4 pb-4 sm:pb-6">
      {/* h-10 matches the Draft section's title row - its DraftSubNav
          sibling is naturally taller than a bare h1, and pinning both rows
          to the same explicit height keeps "Gameweek N" and the content
          below it aligned across the two sections. */}
      <div className="flex items-center justify-between gap-4 mb-5 h-10">
        <div className="flex items-baseline gap-2">
          {/* GameweekHeading abbreviates to GW{N} below sm - needed here
              specifically because "Gameweek N" + PROVISIONAL (the longest
              status word) + the Make Your Picks pill don't fit on one
              line on a phone otherwise. */}
          <GameweekHeading gameweekNumber={gameweekNumber} />
          <GameweekStatusLabel status={status} />
        </div>
        <BlackjackHeaderAction pickingWindowOpen={pickingWindowOpen} />
      </div>
      {children}
    </main>
  );
}
