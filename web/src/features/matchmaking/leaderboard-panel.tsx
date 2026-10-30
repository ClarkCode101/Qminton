import { OverlayPanel } from "@/components/overlay-panel";
import { buildLeaderboard, formatWinRate, MIN_GAMES_FOR_RATE } from "@/features/matchmaking/leaderboard";
import { useMatchResults } from "@/features/matchmaking/use-matchmaking";
import type { Player } from "@/services/players";

// Leaderboard overlay (owner, 2026-10-30): who won the most this session.
// Results come from the "Team 1 won" / "Team 2 won" buttons on the courts.
export function LeaderboardPanel({ queueId, players, onClose }: { queueId: string; players: Player[]; onClose: () => void }) {
  const resultsQuery = useMatchResults(queueId, { enabled: true });
  const names = new Map(players.map((player) => [player.id, player.name]));
  const rows = resultsQuery.data ? buildLeaderboard(resultsQuery.data, names) : [];

  return (
    <OverlayPanel eyebrow="Leaderboard" title="Most wins" maxWidthClassName="max-w-xl" onClose={onClose}>
      {resultsQuery.isError ? (
        <div role="alert" className="py-8 text-center text-sm text-slate-600">
          <p>Could not load the results. Check your connection and try again.</p>
          <button
            type="button"
            onClick={() => void resultsQuery.refetch()}
            className="mt-3 inline-flex min-h-9 items-center rounded-xl border border-sky-200 bg-white px-4 font-semibold text-sky-700 transition-colors hover:bg-sky-50 cursor-pointer"
          >
            Try again
          </button>
        </div>
      ) : resultsQuery.isPending ? (
        <p className="py-10 text-center text-sm text-slate-500">Loading...</p>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-sky-200 bg-sky-50/40 px-4 py-10 text-center text-sm text-slate-500">
          No results yet. Tap &quot;Team 1 won&quot; or &quot;Team 2 won&quot; when a game ends.
        </div>
      ) : (
        <>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-[11px] uppercase tracking-[0.14em] text-slate-500">
                <th className="w-10 py-2 font-semibold">#</th>
                <th className="py-2 font-semibold">Player</th>
                <th className="w-14 py-2 text-right font-semibold">Wins</th>
                <th className="w-16 py-2 text-right font-semibold">W-L</th>
                <th className="w-16 py-2 text-right font-semibold">Win %</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.playerId} className="border-b border-slate-100 last:border-0">
                  <td className="py-2.5 tabular-nums text-slate-500">
                    {row.rank <= 3 ? (
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                          row.rank === 1 ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {row.rank}
                      </span>
                    ) : (
                      <span className="pl-2">{row.rank}</span>
                    )}
                  </td>
                  <td className="truncate py-2.5 font-semibold text-slate-900">{row.name}</td>
                  <td className="py-2.5 text-right text-base font-black tabular-nums text-slate-900">{row.wins}</td>
                  <td className="py-2.5 text-right tabular-nums text-slate-600">
                    {row.wins}-{row.losses}
                  </td>
                  <td className="py-2.5 text-right tabular-nums text-slate-600">{formatWinRate(row.winRate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-slate-500">
            Only games with a result count. Win % shows from {MIN_GAMES_FOR_RATE} results.
          </p>
        </>
      )}
    </OverlayPanel>
  );
}
