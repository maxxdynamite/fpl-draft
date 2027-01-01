"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Player, Club } from "@/lib/players";
import { SWAP_FEE, type BlackjackPicks, type BlackjackPickRequest } from "@/lib/blackjackPicks";
import { PlayerAvatar } from "./PlayerAvatar";

const REQUIRED_PICKS = 4;

type ManagerOption = { entryId: number; managerName: string; teamName: string };

// player.status: "a" available, "i" injured, "s" suspended, "u"
// unavailable, "d" doubtful. Blank for "a" - most players are available
// most of the time, and a warning label should only ever appear for the
// exception, not the default case.
const STATUS_LABELS: Record<string, string> = {
  i: "Injured",
  s: "Suspended",
  u: "Unavailable",
  d: "Doubtful",
};

// Squad-sheet order, not alphabetical - GKP/DEF/MID/FWD is how every real
// team sheet groups players, and it's how managers actually scan a club's
// roster when picking.
const POSITION_ORDER: Record<string, number> = { GKP: 0, DEF: 1, MID: 2, FWD: 3 };

export function BlackjackPicksForm({
  managers,
  players,
  clubs,
  existingPicks,
  pendingRequests,
}: {
  managers: ManagerOption[];
  players: Player[];
  clubs: Club[];
  existingPicks: BlackjackPicks[];
  pendingRequests: BlackjackPickRequest[];
}) {
  const router = useRouter();
  const [selectedEntryId, setSelectedEntryId] = useState<number | "">("");
  const [selectedClubId, setSelectedClubId] = useState<number>(clubs[0]?.id ?? 0);
  const [selectedPlayerIds, setSelectedPlayerIds] = useState<number[]>([]);
  // Undo stack for this manager's current edit session - every *actual*
  // change to selectedPlayerIds pushes its prior value here first, so
  // Undo can step back through them one at a time, not just jump to the
  // original 4. Cleared whenever the session itself resets (switching
  // manager, or a successful submit) - it's not meant to survive past
  // either of those.
  const [history, setHistory] = useState<number[][]>([]);
  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  const playersById = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const picksByEntry = useMemo(
    () => new Map(existingPicks.map((p) => [p.entryId, p])),
    [existingPicks],
  );
  const requestsByEntry = useMemo(
    () => new Map(pendingRequests.map((r) => [r.entryId, r])),
    [pendingRequests],
  );

  // The manager's live, approved picks - the baseline a swap is judged
  // against, not whatever's mid-edit in this form. Only a genuine edit
  // (4 already-live picks) counts as a swap; a first-ever submission has
  // nothing to replace, so the 0-goal restriction below doesn't apply.
  const existingForSelected = selectedEntryId === "" ? undefined : picksByEntry.get(selectedEntryId);
  const isEditingExisting = existingForSelected?.playerIds.length === REQUIRED_PICKS;
  const originalPickIds = existingForSelected?.playerIds ?? [];
  const requestForSelected = selectedEntryId === "" ? undefined : requestsByEntry.get(selectedEntryId);

  // A player already on the live team can only be swapped OUT if they've
  // scored 0 this season; a player not on the live team can only be
  // swapped IN under the same rule - matches the server-side check in
  // app/api/blackjack/picks/route.ts exactly, just surfaced here so the
  // grid doesn't let you select something that'd be rejected anyway.
  function isLockedIn(player: Player) {
    return isEditingExisting && originalPickIds.includes(player.id) && player.goals !== 0;
  }
  function isBlockedAsReplacement(player: Player) {
    return isEditingExisting && !originalPickIds.includes(player.id) && player.goals !== 0;
  }

  // How many of the original 4 this selection actually swaps out - the
  // fee is per player changed, not per submission, so swapping 2 at once
  // costs double. 0 for a first-ever submission (isEditingExisting false)
  // or whenever nothing's changed yet.
  const numChanges = isEditingExisting
    ? originalPickIds.filter((id) => !selectedPlayerIds.includes(id)).length
    : 0;

  function handleSelectParticipant(entryId: number) {
    setSelectedEntryId(entryId);
    setStatus("idle");
    setMessage(null);
    setHistory([]);
    const existing = picksByEntry.get(entryId);
    setSelectedPlayerIds(
      existing && existing.playerIds.length === REQUIRED_PICKS ? existing.playerIds : [],
    );
  }

  // Reads selectedPlayerIds directly (not the functional-updater form
  // togglePlayer used before) so a real change can be detected and
  // pushed onto the undo stack - a blocked/no-op toggle (locked-in,
  // already-full, blocked-as-replacement) shouldn't leave a dead entry
  // on the stack that undoes to an identical state.
  function togglePlayer(player: Player) {
    let next = selectedPlayerIds;
    if (selectedPlayerIds.includes(player.id)) {
      if (isLockedIn(player)) return;
      next = selectedPlayerIds.filter((id) => id !== player.id);
    } else {
      if (selectedPlayerIds.length >= REQUIRED_PICKS) return;
      if (isBlockedAsReplacement(player)) return;
      next = [...selectedPlayerIds, player.id];
    }
    setHistory((h) => [...h, selectedPlayerIds]);
    setSelectedPlayerIds(next);
  }

  function undo() {
    setHistory((h) => {
      if (h.length === 0) return h;
      setSelectedPlayerIds(h[h.length - 1]);
      return h.slice(0, -1);
    });
  }

  async function handleSubmit() {
    if (!selectedEntryId || selectedPlayerIds.length !== REQUIRED_PICKS) return;
    setStatus("submitting");
    setMessage(null);
    try {
      const res = await fetch("/api/blackjack/picks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entryId: selectedEntryId, playerIds: selectedPlayerIds }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus("error");
        setMessage(data.error ?? "Something went wrong.");
        return;
      }
      setStatus("success");
      setHistory([]);
      setMessage("Request submitted - awaiting approval. Heading back to Blackjack…");
      setTimeout(() => router.push("/blackjack"), 900);
    } catch {
      setStatus("error");
      setMessage("Something went wrong. Try again.");
    }
  }

  const clubPlayers = players
    .filter((p) => p.club.id === selectedClubId)
    .sort(
      (a, b) =>
        (POSITION_ORDER[a.position] ?? 99) - (POSITION_ORDER[b.position] ?? 99) ||
        a.name.localeCompare(b.name),
    );

  return (
    <div className="grid gap-4">
      <div className="rounded-2xl bg-white dark:bg-zinc-900 shadow-[var(--shadow-soft)] ring-1 ring-black/[0.03] dark:ring-white/[0.06] p-4 sm:p-5">
        <label className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400 dark:text-zinc-500">
          Who&apos;s picking?
        </label>
        {/* relative wrapper + appearance-none - the native select arrow
            renders flush against the box's own edge with no way to give it
            breathing room via padding alone, so it's replaced with a
            custom chevron that's actually positioned off the edge. */}
        <div className="relative mt-1.5">
          <select
            value={selectedEntryId}
            onChange={(e) => handleSelectParticipant(Number(e.target.value))}
            className="w-full appearance-none rounded-lg pl-3 pr-9 py-2 text-sm font-semibold bg-black/[0.03] dark:bg-white/[0.06] text-zinc-900 dark:text-white ring-1 ring-black/[0.06] dark:ring-white/[0.1]"
          >
            <option value="" disabled>
              Select your name…
            </option>
            {managers.map((m) => (
              <option key={m.entryId} value={m.entryId}>
                {m.managerName} — {m.teamName}
              </option>
            ))}
          </select>
          <svg
            width="10"
            height="10"
            viewBox="0 0 12 12"
            fill="none"
            className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 rotate-180 text-zinc-400 dark:text-zinc-500"
          >
            <path
              d="M2.5 7.5L6 4L9.5 7.5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </div>

      {selectedEntryId !== "" && (
        <>
          {requestForSelected && (
            <div
              className={`rounded-2xl p-3.5 text-xs font-semibold ring-1 ${
                requestForSelected.status === "pending"
                  ? "bg-amber-500/10 text-amber-700 dark:text-amber-400 ring-amber-500/20"
                  : "bg-rose-500/10 text-rose-700 dark:text-rose-400 ring-rose-500/20"
              }`}
            >
              {requestForSelected.status === "pending"
                ? "Awaiting approval: "
                : "Your last request was denied: "}
              {requestForSelected.playerIds
                .map((id) => playersById.get(id)?.name ?? "Unknown")
                .join(", ")}
              {requestForSelected.status === "pending" && " - submitting again will replace it."}
            </div>
          )}
          <div className="rounded-2xl bg-white dark:bg-zinc-900 shadow-[var(--shadow-soft)] ring-1 ring-black/[0.03] dark:ring-white/[0.06] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400 dark:text-zinc-500">
                Your picks
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={history.length === 0}
                  onClick={undo}
                  className="flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 disabled:opacity-30 disabled:cursor-not-allowed hover:text-zinc-900 dark:hover:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors"
                >
                  <svg
                    width="11"
                    height="11"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
                  </svg>
                  Undo
                </button>
                <p className="text-xs font-bold tabular-nums text-zinc-500 dark:text-zinc-400">
                  {selectedPlayerIds.length} / {REQUIRED_PICKS} selected
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 mt-2 min-h-[2rem]">
              {selectedPlayerIds.length === 0 && (
                <p className="text-xs text-zinc-400 dark:text-zinc-500">
                  Pick {REQUIRED_PICKS} players below.
                </p>
              )}
              {selectedPlayerIds.map((id) => {
                const player = playersById.get(id);
                if (!player) return null;
                const lockedIn = isLockedIn(player);
                return (
                  <button
                    key={id}
                    type="button"
                    disabled={lockedIn}
                    title={lockedIn ? `Already scored ${player.goals} - can't swap out` : undefined}
                    onClick={() => togglePlayer(player)}
                    className={`flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full text-xs font-semibold ${
                      lockedIn
                        ? "bg-black/[0.06] dark:bg-white/[0.08] text-zinc-500 dark:text-zinc-400 cursor-not-allowed"
                        : "bg-gradient-to-r from-[#00ff85] to-[#04f5ff] text-[#04211a]"
                    }`}
                  >
                    <PlayerAvatar
                      photoUrl={player.photoUrl}
                      containerClassName="h-5 w-5 rounded-full overflow-hidden shrink-0"
                      imageSize={20}
                      imageClassName="h-5 w-5 object-cover object-top"
                      fallbackClassName={lockedIn ? "h-3.5 w-3.5 text-zinc-400" : "h-3.5 w-3.5 text-[#04211a]/50"}
                    />
                    {player.name}
                    {lockedIn ? (
                      <span aria-hidden="true" title="Can't swap out">
                        🔒
                      </span>
                    ) : (
                      <span aria-hidden="true">×</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {clubs.map((club) => (
              <button
                key={club.id}
                type="button"
                onClick={() => setSelectedClubId(club.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${
                  selectedClubId === club.id
                    ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-[var(--shadow-soft)]"
                    : "bg-black/[0.04] dark:bg-white/[0.06] text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                }`}
              >
                {club.shortName}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
            {clubPlayers.map((player) => {
              const isSelected = selectedPlayerIds.includes(player.id);
              const isFull = selectedPlayerIds.length >= REQUIRED_PICKS && !isSelected;
              const lockedIn = isSelected && isLockedIn(player);
              const blockedAsReplacement = !isSelected && isBlockedAsReplacement(player);
              const disabled = isFull || lockedIn || blockedAsReplacement;
              return (
                <button
                  key={player.id}
                  type="button"
                  disabled={disabled}
                  title={
                    lockedIn
                      ? `Already scored ${player.goals} - can't swap out`
                      : blockedAsReplacement
                        ? `Has scored ${player.goals} - only 0-goal players can be picked as a swap`
                        : undefined
                  }
                  onClick={() => togglePlayer(player)}
                  className={`flex items-center gap-2 p-2 rounded-xl text-left transition-all ring-1 ${
                    isSelected
                      ? "bg-gradient-to-br from-[#00ff85]/15 to-[#04f5ff]/15 ring-[#00b368] dark:ring-[#00ff85]"
                      : disabled
                        ? "bg-black/[0.02] dark:bg-white/[0.03] ring-black/[0.03] dark:ring-white/[0.06] opacity-40 cursor-not-allowed"
                        : "bg-white dark:bg-zinc-900 ring-black/[0.03] dark:ring-white/[0.06] hover:ring-black/[0.1] dark:hover:ring-white/[0.2] shadow-[var(--shadow-soft)]"
                  }`}
                >
                  <PlayerAvatar
                    photoUrl={player.photoUrl}
                    containerClassName="h-12 w-12 rounded-full shrink-0 bg-black/[0.04] dark:bg-white/[0.06] overflow-hidden"
                    imageSize={63}
                    imageClassName="h-[63px] w-[63px] object-cover object-top"
                    fallbackClassName="h-6 w-6 text-zinc-400 dark:text-zinc-500"
                    headroomOffset="pt-1.5"
                  />
                  <span className="min-w-0">
                    <span className="block text-xs font-bold truncate">{player.name}</span>
                    <span className="block text-[10px] text-zinc-400 dark:text-zinc-500">
                      {player.position}
                      {STATUS_LABELS[player.status] && (
                        <span className="text-rose-500 dark:text-rose-400">
                          {" "}
                          · {STATUS_LABELS[player.status]}
                        </span>
                      )}
                      {(lockedIn || blockedAsReplacement) && (
                        <span className="text-rose-500 dark:text-rose-400">
                          {" "}
                          · {lockedIn ? "Can't swap out" : "Has scored"}
                        </span>
                      )}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {numChanges > 0 && (
            <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
              {numChanges} swap{numChanges === 1 ? "" : "s"} · £{numChanges * SWAP_FEE} once
              approved, straight into the Blackjack pot.
            </p>
          )}

          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={selectedPlayerIds.length !== REQUIRED_PICKS || status === "submitting"}
              onClick={handleSubmit}
              className="px-5 py-2 rounded-full text-sm font-semibold bg-gradient-to-r from-[#00ff85] to-[#04f5ff] text-[#04211a] shadow-[var(--shadow-soft)] disabled:opacity-40 disabled:cursor-not-allowed hover:opacity-90 transition-opacity"
            >
              {status === "submitting" ? "Requesting…" : "Request picks"}
            </button>
            {message && (
              <p
                className={`text-sm font-semibold ${
                  status === "error"
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-emerald-600 dark:text-emerald-400"
                }`}
              >
                {message}
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
