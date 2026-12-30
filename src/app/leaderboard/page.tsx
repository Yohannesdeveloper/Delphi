"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRealtimeSync } from "@/lib/supabase-browser";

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

  const loadLeaderboard = useCallback(async () => {
    try {
      const res = await fetch("/api/leaderboard", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setEntries(d.leaderboard ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLeaderboard();
  }, [loadLeaderboard]);

  useRealtimeSync(
    "leaderboard_live",
    [{ table: "users" }, { table: "positions" }, { table: "trades" }],
    loadLeaderboard,
    true,
    8000
  );

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="skeuo-card rounded-2xl p-5 sm:p-6">
        <h1 className="text-2xl font-bold text-slate-900">Leaderboard</h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Top traders ranked by total equity in ETB (available balance plus open positions).
        </p>
      </div>

      {loading ? (
        <div className="h-64 animate-pulse rounded-2xl skeuo-card" />
      ) : entries.length === 0 ? (
        <div className="skeuo-card rounded-2xl p-10 text-center text-sm font-medium text-slate-500">
          No traders on the leaderboard yet.
        </div>
      ) : (
        <div className="skeuo-card overflow-hidden rounded-2xl">
          <div className="grid grid-cols-12 gap-2 border-b border-slate-200/80 dark:border-zinc-800 px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            <div className="col-span-2 sm:col-span-1">Rank</div>
            <div className="col-span-5 sm:col-span-5">Trader</div>
            <div className="col-span-2 text-right hidden sm:block">Trades</div>
            <div className="col-span-2 text-right hidden sm:block">Net P&amp;L</div>
            <div className="col-span-5 sm:col-span-2 text-right">Equity</div>
          </div>

          <div className="divide-y divide-slate-200/70 dark:divide-zinc-800">
            {entries.map((entry, idx) => {
              const rank = idx + 1;
              return (
                <div
                  key={entry.id}
                  className="grid grid-cols-12 gap-2 items-center px-4 py-3.5 text-sm"
                >
                  <div className="col-span-2 sm:col-span-1 font-bold text-slate-700">
                    #{rank}
                  </div>
                  <div className="col-span-5 sm:col-span-5 font-semibold text-slate-900 truncate">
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
                  <div className="col-span-5 sm:col-span-2 text-right font-mono font-bold text-slate-900">
                    {entry.total_equity.toLocaleString()} ETB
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
