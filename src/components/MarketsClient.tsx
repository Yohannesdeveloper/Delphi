"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { useAuth } from "./AuthProvider";
import { CircularGauge, ProbabilityChart, Sparkline } from "./ProbabilityChart";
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

  const headlines = useMemo(() => {
    return [...markets]
      .filter((m) => m.status === "OPEN")
      .sort((a, b) => b.volume_points - a.volume_points)
      .slice(0, 3);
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
    <div>
      {/* Second-tier Category Navigation Bar */}
      <div className="border-b border-slate-200 dark:border-zinc-800 bg-white dark:bg-black transition-colors">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 flex items-center justify-between gap-4 overflow-x-auto">
          <div className="flex items-center gap-6">
            {CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  onClick={() => setCategory(cat)}
                  className={`shrink-0 py-3 text-xs sm:text-sm font-medium border-b-2 transition flex items-center gap-1.5 ${
                    active
                      ? "border-blue-600 text-blue-600 dark:text-blue-400 font-semibold"
                      : "border-transparent text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <span>{cat}</span>
                  <span className="rounded-md bg-slate-100 dark:bg-zinc-900 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:text-zinc-300">
                    {categoryCounts[cat] ?? 0}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="hidden md:block relative w-60 py-1.5 shrink-0">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search markets"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-100/80 dark:bg-zinc-900 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white outline-none focus:bg-white dark:focus:bg-black focus:border-blue-600"
            />
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 space-y-6">
        {/* Hero */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-slate-500 dark:text-zinc-400 mb-1">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <span>Ethiopia Prediction Market</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              {user?.display_name
                ? `Welcome, ${user.display_name}`
                : "The future, priced in."}
            </h1>
            <p className="text-sm text-slate-500 dark:text-zinc-400 mt-0.5">
              Predict real-world events in Ethiopia and trade Yes/No positions in ETB.
            </p>
          </div>
        </div>

        {/* Spotlight + Making Headlines */}
        {spotlight ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-8 skeuo-card rounded-2xl p-5 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                    In the spotlight · {spotlight.category}
                  </span>
                  <Link
                    href={`/markets/${spotlight.id}`}
                    className="block text-lg sm:text-xl font-bold text-slate-900 hover:text-blue-600 mt-1 transition"
                  >
                    {spotlight.title}
                  </Link>
                </div>
                <CircularGauge percent={spotlight.yesPercent} />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                <div className="md:col-span-5 space-y-3">
                  <p className="text-xs text-slate-600 line-clamp-3">
                    {spotlight.description}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => setTradeTarget({ market: spotlight, side: "YES" })}
                      className="skeuo-btn-yes rounded-lg py-2 px-3 text-xs font-bold flex items-center justify-between"
                    >
                      <span>Yes</span>
                      <span>{(spotlight.yesPercent / 100).toFixed(2)} ETB</span>
                    </button>
                    <button
                      onClick={() => setTradeTarget({ market: spotlight, side: "NO" })}
                      className="skeuo-btn-no rounded-lg py-2 px-3 text-xs font-bold flex items-center justify-between"
                    >
                      <span>No</span>
                      <span>{(spotlight.noPercent / 100).toFixed(2)} ETB</span>
                    </button>
                  </div>
                </div>
                <div className="md:col-span-7">
                  <ProbabilityChart
                    history={(spotlight.sparkline ?? [spotlight.yesProb]).map((p, i) => ({
                      yes_prob: p,
                      created_at: new Date(
                        Date.now() - ((spotlight.sparkline?.length ?? 1) - 1 - i) * 86400000
                      ).toISOString(),
                    }))}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-zinc-800 text-xs text-slate-500">
                <span>
                  {Math.round(spotlight.volume_points).toLocaleString()} ETB Vol. ·{" "}
                  {spotlight.traders_count} traders
                </span>
                <Link
                  href={`/markets/${spotlight.id}`}
                  className="font-semibold text-blue-600 hover:underline"
                >
                  Trade details →
                </Link>
              </div>
            </div>

            {/* Making Headlines Sidebar */}
            <div className="lg:col-span-4 skeuo-card rounded-2xl p-5 flex flex-col justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900 mb-3">
                  Making headlines
                </h2>
                {headlines.length === 0 ? (
                  <p className="text-xs text-slate-500">No active markets yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-zinc-800">
                    {headlines.map((h, i) => {
                      const d = h.delta ?? 0;
                      return (
                        <Link
                          key={h.id}
                          href={`/markets/${h.id}`}
                          className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0 group"
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <span className="text-xs font-bold text-slate-400 tabular-nums mt-0.5">
                              0{i + 1}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-900 group-hover:text-blue-600 line-clamp-2 transition">
                                {h.title}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {h.category} · {h.yesPercent}% Yes
                              </div>
                            </div>
                          </div>
                          {d !== 0 && (
                            <span
                              className={`shrink-0 text-xs font-bold tabular-nums ${
                                d > 0 ? "text-emerald-600" : "text-rose-600"
                              }`}
                            >
                              {d > 0 ? `+${d}%` : `${d}%`}
                            </span>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="pt-3 mt-3 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between text-xs text-slate-500">
                <span>Live probability feed</span>
                <Link href="/leaderboard" className="font-semibold text-blue-600 hover:underline">
                  Leaderboard →
                </Link>
              </div>
            </div>
          </div>
        ) : (
          <div className="skeuo-card rounded-2xl p-8 text-center space-y-2">
            <h2 className="text-lg font-bold text-slate-900">No markets live yet</h2>
            <p className="text-sm text-slate-500">
              Published prediction markets will appear here with live probability charts.
            </p>
          </div>
        )}

        {/* Mobile Search & Filter Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-slate-900 dark:text-white">
              All markets
            </span>
            <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">
              ({filtered.length})
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="md:hidden relative w-44">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full rounded-lg skeuo-input pl-8 pr-2 py-1.5 text-xs outline-none"
              />
            </div>

            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as "featured" | "volume" | "ending")
              }
              className="rounded-lg skeuo-input px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none"
            >
              <option value="featured">Trending</option>
              <option value="volume">Highest Volume</option>
              <option value="ending">Ending Soon</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "OPEN" | "RESOLVED" | "ALL")
              }
              className="rounded-lg skeuo-input px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none"
            >
              <option value="ALL">All Status</option>
              <option value="OPEN">Open</option>
              <option value="RESOLVED">Resolved</option>
            </select>
          </div>
        </div>

        {/* 4-Column Prediction Cards Grid with Per-Card Probability Graph */}
        {filtered.length === 0 ? (
          markets.length > 0 ? (
            <div className="skeuo-card rounded-2xl p-10 text-center">
              <p className="text-sm font-medium text-slate-600">
                No markets match your filter.
              </p>
              <button
                onClick={() => {
                  setCategory("All");
                  setStatusFilter("ALL");
                  setQuery("");
                }}
                className="skeuo-btn-neutral mt-3 rounded-lg px-4 py-1.5 text-xs font-semibold"
              >
                Reset filters
              </button>
            </div>
          ) : null
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filtered.map((market) => {
              const isOpen = market.status === "OPEN";
              const sparkPts =
                market.sparkline && market.sparkline.length > 0
                  ? market.sparkline
                  : [market.yesProb, market.yesProb];

              return (
                <div
                  key={market.id}
                  className="group skeuo-card skeuo-card-hover flex flex-col justify-between rounded-2xl p-4"
                >
                  {/* Card Header: Category + Title + Circular Gauge */}
                  <div className="flex items-start justify-between gap-2.5 mb-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 mb-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          {market.category}
                        </span>
                        {market.status === "RESOLVED" && (
                          <span className="rounded bg-slate-100 dark:bg-zinc-800 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 dark:text-zinc-300">
                            {market.outcome}
                          </span>
                        )}
                      </div>
                      <Link
                        href={`/markets/${market.id}`}
                        className="block text-sm font-bold text-slate-900 group-hover:text-blue-600 leading-snug line-clamp-2 transition"
                      >
                        {market.title}
                      </Link>
                    </div>
                    <CircularGauge percent={market.yesPercent} />
                  </div>

                  {/* Per-Card Probability Graph */}
                  <div className="my-2">
                    <Sparkline
                      points={sparkPts}
                      seedKey={market.id}
                      positive={market.yesPercent >= 50}
                      className="w-full h-12"
                    />
                  </div>

                  {/* Yes / No Pills & Footer */}
                  <div className="space-y-2.5">
                    {isOpen ? (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          onClick={() => setTradeTarget({ market, side: "YES" })}
                          className="skeuo-btn-yes rounded-lg py-2 px-2.5 text-xs font-bold flex items-center justify-between"
                        >
                          <span>Yes</span>
                          <span>{(market.yesPercent / 100).toFixed(2)} ETB</span>
                        </button>
                        <button
                          onClick={() => setTradeTarget({ market, side: "NO" })}
                          className="skeuo-btn-no rounded-lg py-2 px-2.5 text-xs font-bold flex items-center justify-between"
                        >
                          <span>No</span>
                          <span>{(market.noPercent / 100).toFixed(2)} ETB</span>
                        </button>
                      </div>
                    ) : (
                      <Link
                        href={`/markets/${market.id}`}
                        className="skeuo-btn-neutral block text-center w-full rounded-lg py-2 text-xs font-semibold"
                      >
                        View Result
                      </Link>
                    )}

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-zinc-800 text-[11px] text-slate-500">
                      <span>{Math.round(market.volume_points).toLocaleString()} ETB Vol.</span>
                      <span>{market.traders_count} traders</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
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
