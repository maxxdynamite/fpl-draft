"use client";

import { useEffect } from "react";

// Universal safety net, not a replacement for the specific silent-
// degrade fallbacks added to lib/ (getLiveGameweek, getPlGameweekStatus,
// getGameweekGoalsByPlayerId, getDraftOrder, getCurrentGameweek's own
// finished flag) - this only ever fires for something those didn't
// already catch, most likely a genuinely foundational source (Google
// Sheets, the full player pool) being unavailable, where there's no
// safe fake data to substitute. Renders inside the root layout (TopNav
// still shows, other sections stay reachable) - catches errors from any
// nested layout/page below the root, but NOT the root layout itself
// (that needs global-error.tsx instead, since this boundary is rendered
// *by* the root layout).
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Page-level error boundary caught:", error);
  }, [error]);

  return (
    <main className="flex-1 w-full max-w-md mx-auto px-4 sm:px-6 pt-10 pb-10">
      <div className="rounded-2xl bg-white dark:bg-zinc-900 shadow-[var(--shadow-soft)] ring-1 ring-black/[0.03] dark:ring-white/[0.06] p-10 text-center">
        <p className="text-lg font-bold">Something went wrong</p>
        <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">
          This page couldn&apos;t load right now - usually a blip on the Premier
          League&apos;s own servers, not this app. Try again in a moment.
        </p>
        <button
          type="button"
          onClick={() => reset()}
          className="mt-5 px-5 py-2 rounded-full text-sm font-semibold bg-gradient-to-r from-[#00ff85] to-[#04f5ff] text-[#04211a] shadow-[var(--shadow-soft)] hover:opacity-90 transition-opacity"
        >
          Try again
        </button>
      </div>
    </main>
  );
}
