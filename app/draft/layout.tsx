import { DraftSubNav } from "@/components/DraftSubNav";
import { DraftCountdown } from "@/components/DraftCountdown";
import { GameweekStatusLabel, type GameweekStatus } from "@/components/GameweekStatusLabel";
import { GameweekHeading } from "@/components/GameweekHeading";
import { getCurrentGameweek } from "@/lib/gameweek";
import { getLiveGameweek, computeGameweekStatus } from "@/lib/liveGwScores";
import { getDraftSchedule } from "@/lib/leagueInfo";

export default async function DraftLayout({ children }: LayoutProps<"/draft">) {
  const [gameweek, liveGameweek, { draftDt, draftStatus }] = await Promise.all([
    getCurrentGameweek(),
    getLiveGameweek(),
    getDraftSchedule(),
  ]);
  // getCurrentGameweek() only ever reports a gameweek once it's finished
  // and synced to the sheet (syncCurrentGameweek skips writing live ones -
  // H2H/streaks shouldn't reflect a result bonus points could still flip),
  // so it lags a full gameweek behind reality while the next one's being
  // played. The live feed fills that gap - preferred whenever it's
  // reporting a gameweek at least as recent as the sheet's. Pre-season,
  // both are null/absent - default to Gameweek 1 with no status pill
  // rather than guessing before a ball's been kicked.
  const useLive =
    liveGameweek !== null &&
    (gameweek === null || liveGameweek.eventNumber >= gameweek.number);
  const gameweekNumber = useLive ? liveGameweek!.eventNumber : (gameweek?.number ?? 1);
  // See computeGameweekStatus's own comment (lib/liveGwScores.ts) for why
  // this - not a locally-derived value - is what every section's status
  // pill is built from.
  const status: GameweekStatus | null = computeGameweekStatus(liveGameweek, gameweek?.number ?? null);
  // draftStatus alone isn't enough - this league's own schedule still
  // reports "pre" well after draftDt has actually passed (a stale field
  // elsewhere, not refreshed once the draft happens), and DraftCountdown
  // correctly renders nothing once its target time is behind us. Without
  // this extra check, that left an empty wrapper div still sitting in
  // the nav row as a real flex item - invisible, but still eating a
  // gap-4 worth of width against its neighbour, which is what first
  // surfaced this: the H2H/Cup toggle measured 16px short of the H2H
  // cards' own right edge specifically because of this phantom gap.
  const showCountdown = draftStatus === "pre" && draftDt && new Date(draftDt).getTime() > Date.now();

  return (
    <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-3 sm:pt-4 pb-4 sm:pb-6">
      <div className="mb-5">
        {/* h-10 is explicit, not incidental - DraftSubNav's own padding
            makes it naturally taller than a bare h1, and the Blackjack
            section's equivalent title row has no such sibling. Pinning
            both rows to the same height keeps "Gameweek N" and the
            content below it aligned across the two sections regardless
            of what sits next to the title. */}
        {/* justify-between only below sm, reset back to the packed-left
            default (justify-normal) at sm and up - below sm, DraftCountdown
            is hidden so this row only ever has two children (the title
            group and the nav group below), and there's real slack between
            them on a phone (the ~60px noted below) that reads better
            pushed to the row's own right edge than left as a gap. At sm+,
            a third child (DraftCountdown) can join the nav group too, and
            the existing packed-together-on-the-left layout there is
            unchanged - until lg (next comment). */}
        {/* lg:grid lg:grid-cols-[1fr_440px] lg:gap-6 on this wrapper
            mirrors the H2H page's own content grid exactly (same
            template, same gap, same shared max-w-6xl/px ancestor) so the
            nav group's lg:justify-between push-right lands on the exact
            edge the H2H cards' own second column sits at, not just the
            row's own full width - which would overshoot past where the
            sidebar actually starts. Only matters at lg: below that the
            page content is single-column anyway, nothing to align
            against. */}
        <div className="h-10 lg:grid lg:grid-cols-[1fr_440px] lg:gap-6">
          <div className="flex h-full items-center justify-between gap-4 sm:justify-normal lg:justify-between">
            <div className="flex items-baseline gap-2">
              <GameweekHeading gameweekNumber={gameweekNumber} />
              <GameweekStatusLabel status={status} />
            </div>
            <div className="flex items-center gap-4">
              <DraftSubNav />
              {showCountdown && (
                // hidden below sm - "Gameweek N" + the H2H/Cup toggle
                // already fill this row on a phone (measured: only ~60px
                // of slack remains at 360px, not enough for even a
                // stripped-down pill), so the same countdown instead gets
                // its own full-width row below rather than being squeezed
                // in here.
                <div className="hidden sm:block">
                  <DraftCountdown draftDt={draftDt} />
                </div>
              )}
            </div>
          </div>
        </div>
        {showCountdown && (
          <div className="sm:hidden mt-3">
            <DraftCountdown draftDt={draftDt} />
          </div>
        )}
      </div>
      {children}
    </main>
  );
}
