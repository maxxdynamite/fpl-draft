import { getManagers } from "@/lib/managers";
import { getStandings } from "@/lib/standings";
import { getGwScores } from "@/lib/gwScores";
import { getBlackjackLeaderboard } from "@/lib/blackjack";
import { getBlackjackSwapFees, SWAP_FEE } from "@/lib/blackjackPicks";
import { getPlayersData } from "@/lib/players";
import { getPlGameweekStatus } from "@/lib/plGameweekStatus";
import { getLiveGameweek } from "@/lib/liveGwScores";
import { resolveCupBracket } from "@/lib/cupBracket";
import { getH2hMatchups } from "@/lib/h2h";
import { computeMotwSotwTallies, computeMotwSotwMoney, groupTiedMotwSotw } from "@/lib/gwScores";
import { PotTile, type PotRow } from "@/components/PotTile";
import { DraftH2hTile } from "@/components/DraftH2hTile";
import { MotwSotwTile } from "@/components/MotwSotwTile";
import { TotalMoneyTile, type TotalRow } from "@/components/TotalMoneyTile";

const DRAFT_ENTRY = 20;
const CUP_ENTRY = 10;
const BLACKJACK_ENTRY = 10;
// Adjust each season if the real Premier League calendar ever changes -
// same convention as lib/pickingWindow.ts's hardcoded transfer window dates.
const FINAL_GAMEWEEK = 38;

export default async function MoneyPage() {
  const [
    managers,
    standings,
    gwScores,
    blackjackParticipants,
    { currentGameweek },
    plStatus,
    liveGameweek,
    matchups,
    swapFees,
  ] = await Promise.all([
    getManagers(),
    getStandings(),
    getGwScores(),
    getBlackjackLeaderboard(),
    getPlayersData(),
    getPlGameweekStatus(),
    getLiveGameweek(),
    getH2hMatchups(),
    getBlackjackSwapFees(),
  ]);

  // Real Premier League calendar - before a ball's been kicked, standings
  // "rank" is just an arbitrary tie-break over all-zero points, so a live
  // pot preview built from it would be actively misleading rather than
  // merely empty. Every money source defaults to £0 for everyone until
  // there's real gameweek data to project from.
  const seasonStarted = currentGameweek > 0;
  // Season-long pots (Draft Overall, Blackjack) don't settle on any
  // gameweek's result individually - only once the whole season's done,
  // gameweek 38 officially locked. A "leading if it ended today" style
  // preview would misrepresent an outcome that's still genuinely
  // undecided, same reasoning as gating H2H/MOTW-SOTW on
  // liveGameweek.finished rather than showing it live all season.
  const seasonComplete =
    plStatus !== null && plStatus.gameweekNumber === FINAL_GAMEWEEK && plStatus.finished;
  const managersByEntry = new Map(managers.map((m) => [m.entryId, m]));

  // Draft league pot - only settles once the season's actually finished
  // (see seasonComplete above); nothing to project before then, since
  // "currently 1st" isn't a real outcome until gameweek 38 locks.
  // 1st nets +180 (200 - 20 entry), 2nd +40 (60 - 20), 3rd £0 (20 back -
  // 20 entry), everyone else just -£20.
  const draftRows: PotRow[] = standings.map((s, i) => {
    const payout = i === 0 ? 200 : i === 1 ? 60 : i === 2 ? 20 : 0;
    return {
      entryId: s.entryId,
      managerName: managersByEntry.get(s.entryId)?.managerName ?? "Unknown",
      net: payout - DRAFT_ENTRY,
    };
  });

  // Cup pot - winner takes it all except the runner-up's own stake, which
  // just comes back to them (net £0) rather than feeding the winner's
  // payout too. Settles whenever a champion's actually crowned (can
  // happen well before gameweek 38 - the Cup itself finishes around
  // Christmas). Everyone stays at £0 until then; bracket elimination
  // doesn't have a meaningful "currently leading" projection the way a
  // points total does, so there's nothing sensible to show early anyway.
  const bracket = resolveCupBracket({ managers, gwScores, liveGameweek });
  const cupRows: PotRow[] = managers.map((m) => {
    if (bracket.champion?.entryId === m.entryId) {
      // Pot minus the runner-up's own refunded entry: CUP_ENTRY * length
      // collected in total, CUP_ENTRY refunded to the runner-up, the rest
      // to the champion - net of their own entry is length - 2 stakes.
      return { entryId: m.entryId, managerName: m.managerName, net: CUP_ENTRY * (managers.length - 2) };
    }
    if (bracket.runnerUp?.entryId === m.entryId) {
      return { entryId: m.entryId, managerName: m.managerName, net: 0 };
    }
    return { entryId: m.entryId, managerName: m.managerName, net: -CUP_ENTRY };
  });

  // Blackjack pot - winner takes all. A busted total can't win even if
  // it's numerically highest, and nobody counts as "leading" until at
  // least one manager has actually made picks. Ties broken by lower
  // entryId, same precedent as the Cup's seeding tie-break.
  const blackjackContenders = blackjackParticipants.filter(
    (p) => p.status !== "bust" && p.players !== null,
  );
  let blackjackLeader = blackjackContenders[0] ?? null;
  for (const p of blackjackContenders) {
    if (
      p.totalGoals > (blackjackLeader?.totalGoals ?? -Infinity) ||
      (p.totalGoals === blackjackLeader?.totalGoals && p.entryId < blackjackLeader.entryId)
    ) {
      blackjackLeader = p;
    }
  }
  // Every approved swap (app/api/blackjack/picks/decide/route.ts) bills
  // the swapping manager £5 and tops up the same pot the winner takes -
  // same "runs to zero" shape as the Cup's own runner-up-refund math:
  // the winner's own swap fees still come off their personal net (they
  // don't get a free pass just because they're winning), but the total
  // collected from everyone feeds back into what they ultimately receive.
  const swapFeeCountByEntry = new Map<number, number>();
  for (const fee of swapFees) {
    swapFeeCountByEntry.set(fee.entryId, (swapFeeCountByEntry.get(fee.entryId) ?? 0) + 1);
  }
  const totalSwapFeeAmount = swapFees.length * SWAP_FEE;
  // Unlike Draft Overall (fully gated on seasonComplete below), this
  // pot's entry fee and any swap fees already paid are real, certain
  // costs the moment they happen - not a projection of who's "leading" an
  // outcome that's still genuinely undecided. So everyone shows that
  // live, certain cost (-entry, minus their own swap fees) regardless of
  // season state; only the *winner's* payout - the one genuinely
  // undecided part - waits for seasonComplete.
  const blackjackRows: PotRow[] = blackjackParticipants.map((p) => {
    const ownSwapFeeAmount = (swapFeeCountByEntry.get(p.entryId) ?? 0) * SWAP_FEE;
    const isWinner = seasonComplete && blackjackLeader?.entryId === p.entryId;
    return {
      entryId: p.entryId,
      managerName: p.managerName,
      net: isWinner
        ? BLACKJACK_ENTRY * (blackjackParticipants.length - 1) +
          totalSwapFeeAmount -
          ownSwapFeeAmount
        : -BLACKJACK_ENTRY - ownSwapFeeAmount,
    };
  });

  // Computed from GW_Scores directly, not Standings' motw_count/sotw_count
  // columns - see computeMotwSotwTallies' own comment for why those are
  // unreliable. Every manager tied for top (or bottom) a given week counts
  // in full toward motwCount/sotwCount; the £ net (computeMotwSotwMoney)
  // instead splits a fixed £5-a-week pot evenly across however many are
  // tied, so the total that moves stays £5 regardless of tie count.
  const motwSotwTallies = computeMotwSotwTallies(gwScores);
  const motwSotwMoney = computeMotwSotwMoney(gwScores);
  const motwSotwRows = standings.map((s) => ({
    entryId: s.entryId,
    managerName: managersByEntry.get(s.entryId)?.managerName ?? "Unknown",
    motwCount: motwSotwTallies.get(s.entryId)?.motwCount ?? 0,
    sotwCount: motwSotwTallies.get(s.entryId)?.sotwCount ?? 0,
    net: motwSotwMoney.get(s.entryId) ?? 0,
  }));

  // Same "wager, not just display" bar as lib/h2h.ts's H2H stake
  // projection: must wait for liveGameweek.finished (FPL's official
  // lockdown), not just live/provisional, since bonus/defensive
  // contribution points can still shuffle who's actually top/bottom right
  // up until then. Strict >, not >=, for the same double-counting reason
  // as everywhere else - equal means it's already synced and settled.
  const syncedLatestGw =
    gwScores.length > 0 ? Math.max(...gwScores.map((r) => r.gameweek)) : null;
  const canProjectLiveMotwSotw =
    liveGameweek !== null &&
    liveGameweek.finished &&
    (syncedLatestGw === null || liveGameweek.eventNumber > syncedLatestGw) &&
    liveGameweek.entries.length > 0;
  // Same tie-grouping as the official MOTW/SOTW determination
  // (groupTiedMotwSotw, lib/gwScores.ts), applied here to the live entries
  // instead.
  const liveGroups = canProjectLiveMotwSotw
    ? groupTiedMotwSotw(
        liveGameweek!.entries.map((e) => ({ entryId: e.entryId, eventTotal: e.eventTotal })),
      )
    : { motwEntryIds: [] as number[], sotwEntryIds: [] as number[] };
  const liveMotwSotwRows = motwSotwRows.map((r) => {
    const isLiveMotw = liveGroups.motwEntryIds.includes(r.entryId);
    const isLiveSotw = liveGroups.sotwEntryIds.includes(r.entryId);
    const liveNet = isLiveMotw
      ? 5 / liveGroups.motwEntryIds.length
      : isLiveSotw
        ? -5 / liveGroups.sotwEntryIds.length
        : 0;
    return {
      ...r,
      motwCount: r.motwCount + (isLiveMotw ? 1 : 0),
      sotwCount: r.sotwCount + (isLiveSotw ? 1 : 0),
      net: r.net + liveNet,
    };
  });

  // Draft Overall only pays out once the season's actually over
  // (seasonComplete) - unlike Blackjack, there's no "certain cost already
  // paid in" to show early here (rank-based payout tiers, not a flat
  // entry fee net), so everyone stays at £0 until then rather than a
  // running "if it ended today" projection. The Cup pays out whenever its
  // own champion is crowned, independent of the season. blackjackRows
  // already carries its own live/final split (see its own comment above),
  // so it needs no separate display variable.
  const displayDraftRows = seasonComplete ? draftRows : draftRows.map((r) => ({ ...r, net: 0 }));
  const displayCupRows =
    bracket.champion !== null ? cupRows : cupRows.map((r) => ({ ...r, net: 0 }));
  const displayMatchups = seasonStarted
    ? matchups
    : matchups.map((m) => ({
        ...m,
        teamA: { ...m.teamA, pl: 0 },
        teamB: { ...m.teamB, pl: 0 },
      }));
  const displayMotwSotwRows = seasonStarted
    ? liveMotwSotwRows
    : motwSotwRows.map((r) => ({ ...r, motwCount: 0, sotwCount: 0, net: 0 }));

  // Grand total across every money source, per manager - summed from
  // exactly the rows each tile above actually renders, so this always
  // matches what's on screen.
  const totalByEntry = new Map<number, number>();
  function addTotal(entryId: number, amount: number) {
    totalByEntry.set(entryId, (totalByEntry.get(entryId) ?? 0) + amount);
  }
  displayDraftRows.forEach((r) => addTotal(r.entryId, r.net));
  displayCupRows.forEach((r) => addTotal(r.entryId, r.net));
  blackjackRows.forEach((r) => addTotal(r.entryId, r.net));
  displayMatchups.forEach((m) => {
    addTotal(m.teamA.entryId, m.teamA.pl);
    addTotal(m.teamB.entryId, m.teamB.pl);
  });
  displayMotwSotwRows.forEach((r) => addTotal(r.entryId, r.net));

  const totalRows: TotalRow[] = managers.map((m) => ({
    entryId: m.entryId,
    managerName: m.managerName,
    net: totalByEntry.get(m.entryId) ?? 0,
  }));

  return (
    // Single flowing grid, not fixed rows of three - Draft Overall/Cup
    // only render once they're actually relevant (seasonComplete/
    // bracket.champion below; Blackjack shows as soon as there are
    // participants at all), so a hardcoded row layout would otherwise
    // leave visible gaps while they're hidden.
    <div className="grid gap-4 items-start sm:grid-cols-3">
      <TotalMoneyTile rows={totalRows} />
      <DraftH2hTile matchups={displayMatchups} />
      <MotwSotwTile rows={displayMotwSotwRows} />
      {seasonComplete && (
        <PotTile
          title="Draft Overall"
          entryFee={DRAFT_ENTRY}
          entrantCount={managers.length}
          rows={displayDraftRows}
        />
      )}
      {bracket.champion !== null && (
        <PotTile
          title="Christmas Cup"
          entryFee={CUP_ENTRY}
          entrantCount={managers.length}
          rows={displayCupRows}
        />
      )}
      {blackjackParticipants.length > 0 && (
        <PotTile
          title="Blackjack"
          entryFee={BLACKJACK_ENTRY}
          entrantCount={blackjackParticipants.length}
          rows={blackjackRows}
          extraPotAmount={totalSwapFeeAmount}
        />
      )}
    </div>
  );
}
