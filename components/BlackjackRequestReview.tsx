"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { SWAP_FEE, type BlackjackPickRequest } from "@/lib/blackjackPicks";

type PlayerLookup = { name: string };

export function BlackjackRequestReview({
  requests,
  managerNamesByEntry,
  livePickIdsByEntry,
  playersById,
}: {
  requests: BlackjackPickRequest[];
  managerNamesByEntry: Record<number, string>;
  livePickIdsByEntry: Record<number, number[]>;
  playersById: Record<number, PlayerLookup>;
}) {
  const router = useRouter();
  const [decidingEntryId, setDecidingEntryId] = useState<number | null>(null);
  const [errorByEntry, setErrorByEntry] = useState<Record<number, string>>({});

  if (requests.length === 0) return null;

  async function decide(entryId: number, action: "approve" | "deny") {
    setDecidingEntryId(entryId);
    setErrorByEntry((cur) => ({ ...cur, [entryId]: "" }));
    try {
      const res = await fetch("/api/blackjack/picks/decide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entryId, action }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorByEntry((cur) => ({ ...cur, [entryId]: data.error ?? "Something went wrong." }));
        return;
      }
      router.refresh();
    } catch {
      setErrorByEntry((cur) => ({ ...cur, [entryId]: "Something went wrong. Try again." }));
    } finally {
      setDecidingEntryId(null);
    }
  }

  return (
    <div className="mt-5 rounded-xl bg-white dark:bg-zinc-900 shadow-[var(--shadow-soft)] ring-1 ring-black/[0.03] dark:ring-white/[0.06] p-4">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400 dark:text-zinc-500 mb-3">
        Pending Blackjack requests
      </p>
      <div className="space-y-3">
        {requests.map((req) => {
          const livePickIds = livePickIdsByEntry[req.entryId] ?? [];
          const removed = livePickIds.filter((id) => !req.playerIds.includes(id));
          const added = req.playerIds.filter((id) => !livePickIds.includes(id));
          const unchanged = req.playerIds.filter((id) => livePickIds.includes(id));
          const name = (id: number) => playersById[id]?.name ?? "Unknown";
          const isDeciding = decidingEntryId === req.entryId;

          return (
            <div
              key={req.entryId}
              className="rounded-lg bg-black/[0.02] dark:bg-white/[0.03] p-3"
            >
              <p className="text-sm font-bold">
                {managerNamesByEntry[req.entryId] ?? "Unknown manager"}
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5 text-xs">
                {removed.map((id) => (
                  <span
                    key={id}
                    className="px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 font-semibold"
                  >
                    − {name(id)}
                  </span>
                ))}
                {added.map((id) => (
                  <span
                    key={id}
                    className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold"
                  >
                    + {name(id)}
                  </span>
                ))}
                {unchanged.map((id) => (
                  <span
                    key={id}
                    className="px-2 py-0.5 rounded-full bg-black/[0.04] dark:bg-white/[0.06] text-zinc-500 dark:text-zinc-400 font-semibold"
                  >
                    {name(id)}
                  </span>
                ))}
              </div>
              {removed.length > 0 && (
                <p className="mt-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
                  {removed.length} swap{removed.length === 1 ? "" : "s"} · £
                  {removed.length * SWAP_FEE} into the Blackjack pot on approval
                </p>
              )}
              {errorByEntry[req.entryId] && (
                <p className="mt-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400">
                  {errorByEntry[req.entryId]}
                </p>
              )}
              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  disabled={isDeciding}
                  onClick={() => decide(req.entryId, "approve")}
                  className="px-3 py-1.5 rounded-full text-xs font-semibold bg-gradient-to-r from-[#00ff85] to-[#04f5ff] text-[#04211a] disabled:opacity-40 hover:opacity-90 transition-opacity"
                >
                  Approve
                </button>
                <button
                  type="button"
                  disabled={isDeciding}
                  onClick={() => decide(req.entryId, "deny")}
                  className="px-3 py-1.5 rounded-full text-xs font-semibold bg-black/[0.06] dark:bg-white/[0.08] text-zinc-700 dark:text-zinc-300 disabled:opacity-40 hover:bg-black/[0.1] dark:hover:bg-white/[0.14] transition-colors"
                >
                  Deny
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
