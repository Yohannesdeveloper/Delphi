"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Search, X } from "lucide-react";
import { MARKET_CATEGORIES } from "@/lib/categories";
import { useRealtimeSync } from "@/lib/supabase-browser";
import { useAuth } from "./AuthProvider";
import { CircularGauge, ProbabilityChart, Sparkline } from "./ProbabilityChart";
import { NeumorphicSelect } from "./NeumorphicSelect";
import TextType from "./TextType";
import { MarketDTO, TradeModal } from "./TradeModal";

export interface EnrichedMarketDTO extends MarketDTO {
  sparkline?: number[];
  delta?: number;
}

const CATEGORIES = ["All", ...MARKET_CATEGORIES];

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
  const [searchOpen, setSearchOpen] = useState(false);
  const [tradeTarget, setTradeTarget] = useState<{
    market: EnrichedMarketDTO;
    side: "YES" | "NO";
  } | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === "/" &&
        !searchOpen &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        e.preventDefault();
        setSearchOpen(true);
      } else if (e.key === "Escape" && searchOpen) {
        setSearchOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [searchOpen]);

  const refreshMarkets = useCallback(async () => {
    try {
      const res = await fetch("/api/markets?status=ALL&includeHistory=1", {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setMarkets(data.markets ?? []);
      }
    } catch {
      // ignore transient errors
    }
  }, []);

  useRealtimeSync(
    "markets_feed_live",
    [{ table: "markets" }, { table: "market_price_history" }],
    refreshMarkets
  );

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
      {/* Floating Glass + Neumorphic Category Bar */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-5">
        <div className="skeuo-card rounded-2xl px-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  onClick={() => setCategory(cat)}
                  className={`shrink-0 py-3 text-xs font-medium border-b-2 transition flex items-center gap-1 ${
                    active
                      ? "border-blue-600 text-blue-600 dark:text-blue-400 font-semibold"
                      : "border-transparent text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <span>{cat}</span>
                  <span className="rounded-md bg-slate-200/70 dark:bg-zinc-900 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 dark:text-zinc-300">
                    {categoryCounts[cat] ?? 0}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="hidden md:flex items-center justify-between w-36 rounded-xl skeuo-input px-2.5 py-1.5 text-xs text-slate-500 dark:text-zinc-400 transition shrink-0"
          >
            <span className="flex items-center gap-1.5 truncate">
              <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="truncate">{query || "Search..."}</span>
            </span>
            <kbd className="rounded bg-white/80 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 px-1 text-[10px] font-semibold text-slate-400">
              /
            </kbd>
          </button>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 space-y-6">
        {/* Hero + Live Exchange Telemetry */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-slate-500 dark:text-zinc-400 mb-1">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Live Prediction Exchange</span>
            </div>
            <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white min-h-[2.5rem] sm:min-h-[2.75rem]">
              <TextType
                text={
                  user?.display_name
                    ? [
                        user.role === "admin"
                          ? `Welcome, Admin ${user.display_name}`
                          : `Welcome, ${user.display_name}`,
                        "The future, priced in.",
                        "Predict real-world events.",
                        "Trade Yes / No in ETB.",
                      ]
                    : [
                        "The future, priced in.",
                        "Predict real-world events.",
                        "Trade Yes / No in ETB.",
                      ]
                }
                typingSpeed={75}
                pauseDuration={1500}
                deletingSpeed={50}
                deleteMode="backspace"
                typeEffect="fade"
                mistakes={0.2}
                cursorStyle="bar"
                cursorGlide
                showCursor
              />
            </h1>
            <p className="text-sm text-slate-500 dark:text-zinc-400 mt-0.5">
              Predict global &amp; local events across politics, finance, sports, tech, and crypto.
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="skeuo-card rounded-xl px-3.5 py-2 text-right">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Open Markets
              </div>
              <div className="text-sm font-extrabold text-slate-900 tabular-nums">
                {markets.filter((m) => m.status === "OPEN").length}
              </div>
            </div>
            <div className="skeuo-card rounded-xl px-3.5 py-2 text-right">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Total Volume
              </div>
              <div className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {Math.round(
                  markets.reduce((sum, m) => sum + m.volume_points, 0)
                ).toLocaleString()}{" "}
                ETB
              </div>
            </div>
            <div className="skeuo-card rounded-xl px-3.5 py-2 text-right hidden sm:block">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Traders
              </div>
              <div className="text-sm font-extrabold text-slate-900 tabular-nums">
                {markets.reduce((sum, m) => sum + m.traders_count, 0)}
              </div>
            </div>
          </div>
        </div>

        {/* Spotlight + Making Headlines */}
        {spotlight ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-8 skeuo-card rounded-2xl p-5 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  {spotlight.image_url && (
                    <img
                      src={spotlight.image_url}
                      alt=""
                      className="h-11 w-11 rounded-xl object-cover border border-white/60 dark:border-zinc-800 shrink-0 mt-0.5"
                    />
                  )}
                  <div className="min-w-0">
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

            <NeumorphicSelect
              value={sortBy}
              onChange={setSortBy}
              options={[
                { value: "featured", label: "Trending" },
                { value: "volume", label: "Highest Volume" },
                { value: "ending", label: "Ending Soon" },
              ]}
            />

            <NeumorphicSelect
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: "ALL", label: "All Status" },
                { value: "OPEN", label: "Open" },
                { value: "RESOLVED", label: "Resolved" },
              ]}
            />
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
                  {/* Card Header: Picture + Category + Title + Circular Gauge */}
                  <div className="flex items-start justify-between gap-2.5 mb-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      {market.image_url && (
                        <img
                          src={market.image_url}
                          alt=""
                          className="h-9 w-9 rounded-xl object-cover border border-white/60 dark:border-zinc-800 shrink-0 mt-0.5"
                        />
                      )}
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
                    </div>
                    <CircularGauge percent={market.yesPercent} />
                  </div>

                  {/* Per-Card Probability Graph + Balance Bar */}
                  <div className="my-2 space-y-1.5">
                    <Sparkline
                      points={sparkPts}
                      seedKey={market.id}
                      positive={market.yesPercent >= 50}
                      className="w-full h-12"
                    />
                    <div className="h-1 w-full overflow-hidden rounded-full bg-rose-100 dark:bg-rose-950/60 flex">
                      <div
                        className="h-full bg-emerald-500 transition-all duration-500"
                        style={{ width: `${market.yesPercent}%` }}
                      />
                    </div>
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

      {searchOpen && (
        <div
          onClick={() => setSearchOpen(false)}
          className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/60 backdrop-blur-xs pt-20 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-2xl overflow-hidden"
          >
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200 dark:border-zinc-800">
              <Search className="h-5 w-5 text-slate-400 shrink-0" />
              <input
                type="text"
                placeholder="Search markets by question, category, or description..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full bg-transparent text-base font-medium text-slate-900 dark:text-white outline-none"
                autoFocus
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="text-xs font-semibold text-slate-400 hover:text-slate-700 dark:hover:text-white"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
                aria-label="Close search"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-zinc-900">
              {filtered.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500 dark:text-zinc-400">
                  No markets found for &ldquo;{query}&rdquo;.
                </div>
              ) : (
                filtered.slice(0, 8).map((m) => (
                  <Link
                    key={m.id}
                    href={`/markets/${m.id}`}
                    onClick={() => setSearchOpen(false)}
                    className="flex items-center justify-between gap-4 px-4 py-3.5 hover:bg-slate-50 dark:hover:bg-zinc-900 transition"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                        {m.category}
                      </div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white truncate mt-0.5">
                        {m.title}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {m.yesPercent}% Yes
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                        {Math.round(m.volume_points).toLocaleString()} ETB
                      </div>
                    </div>
                  </Link>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
