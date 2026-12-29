"use client";

import React, { useEffect, useState } from "react";
import { Medal, Trophy } from "lucide-react";

interface LeaderboardEntry {
  id: string;
  display_name: string;
  points_balance: number;
  positions_value: number;
  total_equity: number;
  net_profit: number;
  trades_count: number;
}

export default function LeaderboardPage() {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/leaderboard", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setEntries(d.leaderboard ?? []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="skeuo-dark-console rounded-2xl p-5 sm:p-6 text-white flex items-center gap-4">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-b from-amber-300 to-amber-600 text-amber-950 border border-amber-200/60 shadow-[inset_0_1px_0_rgba(255,255,255,0.7),0_4px_12px_rgba(245,158,11,0.35)]">
          <Trophy className="h-6 w-6" />
        </div>
        <div>
          <div className="text-[11px] font-bold uppercase tracking-widest text-amber-400">
            HALL OF FORECASTERS
          </div>
          <h1 className="text-2xl font-extrabold">Top Predictors</h1>
          <p className="text-xs sm:text-sm text-slate-300">
            Ranked by total equity (available points + live open positions value).
          </p>
        </div>
      </div>

      {loading ? (
        <div className="h-64 animate-pulse rounded-2xl skeuo-card" />
      ) : entries.length === 0 ? (
        <div className="skeuo-card rounded-2xl p-10 text-center text-sm font-medium text-slate-500">
          No traders on the leaderboard yet.
        </div>
      ) : (
        <div className="skeuo-card overflow-hidden rounded-2xl">
          <div className="grid grid-cols-12 gap-2 border-b border-slate-200 bg-slate-100/80 px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-600">
            <div className="col-span-2 sm:col-span-1">Rank</div>
            <div className="col-span-5 sm:col-span-5">Predictor</div>
            <div className="col-span-2 text-right hidden sm:block">Trades</div>
            <div className="col-span-2 text-right hidden sm:block">Net P&amp;L</div>
            <div className="col-span-5 sm:col-span-2 text-right">Total Equity</div>
          </div>

          <div className="divide-y divide-slate-200/70">
            {entries.map((entry, idx) => {
              const rank = idx + 1;
              return (
                <div
                  key={entry.id}
                  className="grid grid-cols-12 gap-2 items-center px-4 py-3.5 text-sm hover:bg-blue-50/30 transition"
                >
                  <div className="col-span-2 sm:col-span-1 font-extrabold text-slate-800 flex items-center gap-1">
                    {rank <= 3 ? (
                      <Medal
                        className={`h-4 w-4 ${
                          rank === 1
                            ? "text-amber-500"
                            : rank === 2
                            ? "text-slate-400"
                            : "text-amber-700"
                        }`}
                      />
                    ) : null}
                    <span>#{rank}</span>
                  </div>
                  <div className="col-span-5 sm:col-span-5 font-bold text-slate-900 truncate">
                    {entry.display_name}
                  </div>
                  <div className="col-span-2 text-right text-xs font-medium text-slate-500 hidden sm:block">
                    {entry.trades_count}
                  </div>
                  <div
                    className={`col-span-2 text-right font-mono text-xs font-bold hidden sm:block ${
                      entry.net_profit >= 0 ? "text-emerald-600" : "text-rose-600"
                    }`}
                  >
                    {entry.net_profit >= 0 ? "+" : ""}
                    {entry.net_profit.toFixed(0)}
                  </div>
                  <div className="col-span-5 sm:col-span-2 text-right font-mono font-extrabold text-slate-900">
                    {entry.total_equity.toLocaleString()} pts
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
