import { getGwScores } from "./gwScores";
import { withStaleFallback } from "./staleCache";

export type GameweekInfo = {
  number: number;
  finished: boolean;
};

async function fetchGameweekFinished(number: number): Promise<boolean> {
  const res = await fetch(
    "https://draft.premierleague.com/api/bootstrap-static",
    { next: { revalidate: 300 } },
  );
  if (!res.ok) {
    throw new Error(`Failed to fetch bootstrap-static: ${res.status}`);
  }
  const data = await res.json();
  const events: Array<{ id: number; finished: boolean }> =
    data.events?.data ?? [];
  return events.find((e) => e.id === number)?.finished ?? false;
}

const getGameweekFinishedWithFallback = withStaleFallback(
  "getCurrentGameweek.finished",
  fetchGameweekFinished,
);

// The gameweek number comes from the latest entry in GW_Scores — same
// "current" notion the rest of the app uses (H2H latest score, weekly
// awards), not the live FPL fixture calendar, so it stays in sync with
// whatever data has actually been synced. Finished status isn't tracked
// in the sheet though, so that part comes from the live Draft API.
export async function getCurrentGameweek(): Promise<GameweekInfo | null> {
  const gwScores = await getGwScores();
  if (gwScores.length === 0) return null;
  const number = Math.max(...gwScores.map((row) => row.gameweek));

  // number's already settled above (from the sheet, not this fetch) - a
  // failure here should only cost the finished flag, not the gameweek
  // number itself. Falls back to the last known finished status
  // (withStaleFallback above); only degrades all the way to false (not yet
  // confirmed finished - the same conservative "when in doubt, don't claim
  // it's done" direction every other fallback in this app takes) if this
  // gameweek's finished flag has never once been fetched successfully.
  let finished = false;
  try {
    finished = await getGameweekFinishedWithFallback(number);
  } catch (err) {
    console.error("Failed to fetch gameweek finished status and no cached data available, degrading to false:", err);
  }

  return { number, finished };
}
