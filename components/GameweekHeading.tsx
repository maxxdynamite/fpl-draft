// "GW{N}" below sm, "Gameweek {N}" at sm and up - no space after GW,
// unlike the full word. Shared by every section's title row (Draft,
// Blackjack, Money) so the abbreviation and breakpoint can't drift
// between them. Two spans swapped by CSS, not a client component picking
// one at runtime - stays plain server-rendered markup, no hydration
// mismatch risk.
export function GameweekHeading({ gameweekNumber }: { gameweekNumber: number }) {
  return (
    <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
      <span className="sm:hidden">GW{gameweekNumber}</span>
      <span className="hidden sm:inline">Gameweek {gameweekNumber}</span>
    </h1>
  );
}
