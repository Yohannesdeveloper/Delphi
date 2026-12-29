"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { useAuth } from "./AuthProvider";
import { Sparkline } from "./ProbabilityChart";
import { MarketDTO, TradeModal } from "./TradeModal";

export interface EnrichedMarketDTO extends MarketDTO {
  sparkline?: number[];
  delta?: number;
}

const CATEGORIES = ["All", "Economy", "Tech", "Sports", "Culture", "Weather"];

export function MarketsClient({
  initialMarkets,
}: {
  initialMarkets: EnrichedMarketDTO[];
}) {
  const { user } = useAuth();
  const [markets, setMarkets] = useState<EnrichedMarketDTO[]>(initialMarkets);
  const [category, setCategory] = useState("All");
  const [statusFilter, setStatusFilter] = useState<"OPEN" | "RESOLVED" | "ALL">("ALL");
  const [sortBy, setSortBy] = useState<"featured" | "volume" | "ending">("featured");
  const [query, setQuery] = useState("");
  const [tradeTarget, setTradeTarget] = useState<{
    market: EnrichedMarketDTO;
    side: "YES" | "NO";
  } | null>(null);

  const spotlight = useMemo(() => {
    return markets.find((m) => m.status === "OPEN" && m.featured === 1) ?? markets[0];
  }, [markets]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { All: markets.length };
    for (const m of markets) {
      counts[m.category] = (counts[m.category] ?? 0) + 1;
    }
    return counts;
  }, [markets]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = markets.filter((m) => {
      if (category !== "All" && m.category !== category) return false;
      if (statusFilter !== "ALL" && m.status !== statusFilter) return false;
      if (
        q &&
        !m.title.toLowerCase().includes(q) &&
        !m.description.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    if (sortBy === "volume") {
      return [...list].sort((a, b) => b.volume_points - a.volume_points);
    }
    if (sortBy === "ending") {
      return [...list].sort(
        (a, b) => new Date(a.closes_at).getTime() - new Date(b.closes_at).getTime()
      );
    }
    return list;
  }, [markets, category, statusFilter, sortBy, query]);

  function handleMarketUpdated(updated: MarketDTO) {
    setMarkets((prev) =>
      prev.map((m) =>
        m.id === updated.id
          ? {
              ...updated,
              sparkline: [...(m.sparkline ?? []), updated.yesProb].slice(-14),
              delta: m.delta,
            }
          : m
      )
    );
    setTradeTarget((prev) =>
      prev ? { ...prev, market: { ...prev.market, ...updated } } : null
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-5 space-y-5">
      {user?.display_name && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
            Welcome, {user.display_name}
          </h1>
          <span className="text-xs font-semibold text-slate-500 dark:text-zinc-400">
            Balance: {user.points_balance.toLocaleString(undefined, { maximumFractionDigits: 0 })} pts
          </span>
        </div>
      )}

      {/* Featured Market */}
      {spotlight ? (
        <div className="skeuo-dark-console rounded-2xl text-white p-4 sm:p-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-8 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span className="rounded bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-white">
                  Featured
                </span>
                <span>{spotlight.category}</span>
                <span>·</span>
                <span>{Math.round(spotlight.volume_points).toLocaleString()} pts vol</span>
                <span>·</span>
                <span>{spotlight.traders_count} traders</span>
              </div>

              <Link
                href={`/markets/${spotlight.id}`}
                className="block text-xl sm:text-2xl font-bold tracking-tight text-white hover:text-blue-300 transition leading-snug"
              >
                {spotlight.title}
              </Link>

              <p className="text-xs sm:text-sm text-slate-300 line-clamp-2 max-w-2xl">
                {spotlight.description}
              </p>
            </div>

            <div className="lg:col-span-4 rounded-xl skeuo-dark-well p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-medium text-slate-400">
                    Yes probability
                  </div>
                  <div className="text-3xl font-bold text-emerald-400">
                    {spotlight.yesPercent}%
                  </div>
                </div>
                {spotlight.sparkline && (
                  <Sparkline
                    points={spotlight.sparkline}
                    positive={(spotlight.delta ?? 0) >= 0}
                    className="w-24 h-9"
                  />
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  onClick={() => setTradeTarget({ market: spotlight, side: "YES" })}
                  className="skeuo-btn-yes rounded-xl py-2.5 text-xs font-bold"
                >
                  Buy Yes · {spotlight.yesPercent}¢
                </button>
                <button
                  onClick={() => setTradeTarget({ market: spotlight, side: "NO" })}
                  className="skeuo-btn-no rounded-xl py-2.5 text-xs font-bold"
                >
                  Buy No · {spotlight.noPercent}¢
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="skeuo-dark-console rounded-2xl text-white p-8 sm:p-10 text-center space-y-2">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
            DELPHI Prediction Market
          </h1>
          <p className="text-sm text-slate-300 max-w-lg mx-auto">
            No markets are live yet. New prediction markets will appear here once published.
          </p>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="skeuo-card rounded-2xl p-3 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0 rounded-xl skeuo-well p-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition flex items-center gap-1.5 ${
                category === cat
                  ? "bg-slate-900 text-white dark:bg-white dark:text-black shadow-sm"
                  : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <span>{cat}</span>
              <span
                className={`rounded-md px-1.5 py-0.5 text-[11px] font-extrabold leading-none ${
                  category === cat
                    ? "bg-white/20 text-white dark:bg-black/15 dark:text-black"
                    : "bg-slate-300/80 text-slate-800 dark:bg-zinc-800 dark:text-zinc-200"
                }`}
              >
                {categoryCounts[cat] ?? 0}
              </span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[180px] sm:w-56">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search markets..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full rounded-xl skeuo-input pl-9 pr-3 py-2 text-xs sm:text-sm font-medium text-slate-900 outline-none"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as "featured" | "volume" | "ending")
            }
            className="rounded-xl skeuo-input px-3 py-2 text-xs font-semibold text-slate-700 outline-none"
          >
            <option value="featured">Featured</option>
            <option value="volume">Highest Volume</option>
            <option value="ending">Ending Soon</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "OPEN" | "RESOLVED" | "ALL")
            }
            className="rounded-xl skeuo-input px-3 py-2 text-xs font-semibold text-slate-700 outline-none"
          >
            <option value="ALL">All Status</option>
            <option value="OPEN">Open</option>
            <option value="RESOLVED">Resolved</option>
          </select>
        </div>
      </div>

      {/* Markets Grid */}
      {filtered.length === 0 ? (
        markets.length > 0 ? (
          <div className="skeuo-card rounded-2xl p-12 text-center">
            <p className="text-sm font-medium text-slate-700">
              No markets match your current filter.
            </p>
            <button
              onClick={() => {
                setCategory("All");
                setStatusFilter("ALL");
                setQuery("");
              }}
              className="skeuo-btn-neutral mt-4 rounded-xl px-4 py-2 text-xs font-bold"
            >
              Reset Filters
            </button>
          </div>
        ) : null
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((market) => {
            const isOpen = market.status === "OPEN";
            const delta = market.delta ?? 0;

            return (
              <div
                key={market.id}
                className="group skeuo-card skeuo-card-hover flex flex-col justify-between rounded-2xl p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="rounded-md border border-slate-300/80 bg-slate-200/70 dark:border-zinc-800 dark:bg-zinc-900 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
                      {market.category}
                    </span>

                    {market.status === "RESOLVED" ? (
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          market.outcome === "YES"
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                            : market.outcome === "NO"
                            ? "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                            : "bg-slate-200 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300"
                        }`}
                      >
                        Resolved: {market.outcome}
                      </span>
                    ) : market.status === "CLOSED" ? (
                      <span className="rounded-full bg-amber-100 dark:bg-amber-950 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                        Pending
                      </span>
                    ) : (
                      <span className="text-[11px] font-medium text-slate-500">
                        {new Date(market.closes_at).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </span>
                    )}
                  </div>

                  <Link
                    href={`/markets/${market.id}`}
                    className="block text-[15px] font-bold text-slate-900 group-hover:text-blue-600 leading-snug mb-4 transition"
                  >
                    {market.title}
                  </Link>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-2xl font-bold text-slate-900">
                        {market.yesPercent}%
                      </span>
                      <span className="text-xs font-medium text-slate-500">chance</span>
                      {delta !== 0 && (
                        <span
                          className={`text-[11px] font-bold ${
                            delta > 0 ? "text-emerald-600" : "text-rose-600"
                          }`}
                        >
                          {delta > 0 ? `+${delta}%` : `${delta}%`}
                        </span>
                      )}
                    </div>

                    {market.sparkline && market.sparkline.length >= 2 && (
                      <Sparkline
                        points={market.sparkline}
                        positive={delta >= 0}
                        className="w-20 h-7 shrink-0"
                      />
                    )}
                  </div>

                  <div className="h-2 w-full overflow-hidden rounded-full skeuo-well p-0.5 flex">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                      style={{ width: `${market.yesPercent}%` }}
                    />
                  </div>

                  {isOpen ? (
                    <div className="grid grid-cols-2 gap-2.5 pt-1">
                      <button
                        onClick={() => setTradeTarget({ market, side: "YES" })}
                        className="skeuo-btn-yes rounded-xl py-2 text-xs font-bold"
                      >
                        Buy Yes · {market.yesPercent}¢
                      </button>
                      <button
                        onClick={() => setTradeTarget({ market, side: "NO" })}
                        className="skeuo-btn-no rounded-xl py-2 text-xs font-bold"
                      >
                        Buy No · {market.noPercent}¢
                      </button>
                    </div>
                  ) : (
                    <Link
                      href={`/markets/${market.id}`}
                      className="skeuo-btn-neutral block text-center w-full rounded-xl py-2 text-xs font-bold"
                    >
                      View Result
                    </Link>
                  )}

                  <div className="flex items-center justify-between pt-2.5 border-t border-slate-200/80 dark:border-zinc-800 text-[11px] font-medium text-slate-500">
                    <span>{Math.round(market.volume_points).toLocaleString()} pts vol</span>
                    <span>{market.traders_count} traders</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* How it works */}
      <div className="skeuo-card rounded-2xl p-5 sm:p-6">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
          How it works
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs sm:text-sm">
          <div className="rounded-xl skeuo-well p-4">
            <div className="font-bold text-slate-900 mb-1">1. Sign in with phone</div>
            <p className="text-slate-600 text-xs">
              Verify your +251 number via Telegram and start with 1,000 points.
            </p>
          </div>
          <div className="rounded-xl skeuo-well p-4">
            <div className="font-bold text-slate-900 mb-1">2. Trade Yes or No</div>
            <p className="text-slate-600 text-xs">
              Buy positions at live market odds and sell anytime before close.
            </p>
          </div>
          <div className="rounded-xl skeuo-well p-4">
            <div className="font-bold text-slate-900 mb-1">3. Automatic payout</div>
            <p className="text-slate-600 text-xs">
              Each winning share pays 1.00 pt straight to your wallet on settlement.
            </p>
          </div>
        </div>
      </div>

      {tradeTarget && (
        <TradeModal
          market={tradeTarget.market}
          initialSide={tradeTarget.side}
          onClose={() => setTradeTarget(null)}
          onTraded={handleMarketUpdated}
        />
      )}
    </div>
  );
}
