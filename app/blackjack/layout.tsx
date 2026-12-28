import { getPlayersData } from "@/lib/players";
import { isPickingWindowOpen } from "@/lib/pickingWindow";
import { getLiveGameweek, computeGameweekStatus } from "@/lib/liveGwScores";
import { effectiveGameweek } from "@/lib/blackjack";
import { GameweekStatusLabel, type GameweekStatus } from "@/components/GameweekStatusLabel";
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
      {/* "Gameweek N" + status + the pill don't all fit on one line on a
          phone - PROVISIONAL (11 chars, the longest of the three status
          words) pushes the row to ~450px of content in as little as
          ~340px of space below sm, which wrapped mid-phrase rather than
          as a clean second line. Stacked (flex-col) below sm avoids that
          entirely - items-start so the pill sizes to its own content
          instead of stretching full-width under flex-col's default
          stretch. sm:h-10 (not a bare h-10) still matches the Draft
          section's title row once back to one row - see that comment for
          why the heights need to line up - but only applies once there's
          room for one row again. */}
      <div className="flex flex-col items-start gap-2 mb-5 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:h-10">
        <div className="flex items-baseline gap-2">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
            Gameweek {gameweekNumber}
          </h1>
          <GameweekStatusLabel status={status} />
        </div>
        <BlackjackHeaderAction pickingWindowOpen={pickingWindowOpen} />
      </div>
      {children}
    </main>
  );
}
