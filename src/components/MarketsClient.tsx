"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Calendar,
  PlusCircle,
  Search,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import { Sparkline } from "./ProbabilityChart";
import { MagneticButton } from "./MagneticButton";
import { MarketDTO, TradeModal } from "./TradeModal";

export interface EnrichedMarketDTO extends MarketDTO {
  sparkline?: number[];
  delta?: number;
}

const CATEGORIES = ["All", "Economy", "Tech", "Sports", "Culture", "Weather"];

const CATEGORY_COLORS: Record<string, string> = {
  Economy: "bg-blue-50 text-blue-800 border-blue-200",
  Tech: "bg-violet-50 text-violet-800 border-violet-200",
  Sports: "bg-amber-50 text-amber-800 border-amber-200",
  Culture: "bg-pink-50 text-pink-800 border-pink-200",
  Weather: "bg-cyan-50 text-cyan-800 border-cyan-200",
  Politics: "bg-slate-100 text-slate-800 border-slate-200",
};

export function MarketsClient({
  initialMarkets,
}: {
  initialMarkets: EnrichedMarketDTO[];
}) {
  const [markets, setMarkets] = useState<EnrichedMarketDTO[]>(initialMarkets);
  const [category, setCategory] = useState("All");
  const [statusFilter, setStatusFilter] = useState<"OPEN" | "RESOLVED" | "ALL">("OPEN");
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
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Featured Trading Console */}
      {spotlight ? (
        <div className="skeuo-dark-console rounded-2xl text-white p-5 sm:p-7">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-8 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.2)]">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  LIVE MARKET SPOTLIGHT
                </span>
                <span className="rounded-full bg-white/10 border border-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-slate-200">
                  {spotlight.category}
                </span>
                <span className="text-xs text-slate-400 font-medium">
                  {Math.round(spotlight.volume_points).toLocaleString()} pts volume ·{" "}
                  {spotlight.traders_count} traders
                </span>
              </div>

              <Link
                href={`/markets/${spotlight.id}`}
                className="block text-xl sm:text-2xl font-extrabold tracking-tight text-white hover:text-blue-300 transition leading-snug"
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
                  <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                    Implied YES Odds
                  </div>
                  <div className="text-3xl font-extrabold text-emerald-400 drop-shadow-[0_0_10px_rgba(16,185,129,0.3)]">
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
                <MagneticButton
                  onClick={() => setTradeTarget({ market: spotlight, side: "YES" })}
                  className="skeuo-btn-yes rounded-xl py-2.5 text-xs font-extrabold"
                >
                  Buy Yes · {spotlight.yesPercent}¢
                </MagneticButton>
                <MagneticButton
                  onClick={() => setTradeTarget({ market: spotlight, side: "NO" })}
                  className="skeuo-btn-no rounded-xl py-2.5 text-xs font-extrabold"
                >
                  Buy No · {spotlight.noPercent}¢
                </MagneticButton>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="skeuo-dark-console rounded-2xl text-white p-7 sm:p-10 text-center space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full bg-blue-500/15 border border-blue-400/30 px-3 py-1 text-xs font-bold text-blue-300">
            <Sparkles className="h-3.5 w-3.5" />
            DELPHI EXCHANGE · READY FOR LAUNCH
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Ethiopia&apos;s Real-World Prediction Market
          </h1>
          <p className="text-sm text-slate-300 max-w-xl mx-auto">
            No markets are published yet. Open the Admin Command Center to create your first live YES/NO prediction market.
          </p>
          <div className="pt-2">
            <Link
              href="/admin"
              className="skeuo-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-white"
            >
              <PlusCircle className="h-4 w-4" />
              Create First Market
            </Link>
          </div>
        </div>
      )}

      {/* Tactile Filter & Search Console */}
      <div className="skeuo-card rounded-2xl p-3 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0 rounded-xl skeuo-well p-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition flex items-center gap-1.5 ${
                category === cat
                  ? "bg-white text-slate-900 shadow-[0_1px_3px_rgba(15,23,42,0.14),inset_0_1px_0_#fff] border border-slate-200/80"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <span>{cat}</span>
              <span
                className={`rounded-md px-1.5 py-0.2 text-[10px] ${
                  category === cat
                    ? "bg-blue-50 text-blue-700"
                    : "bg-slate-200/70 text-slate-600"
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
            className="rounded-xl skeuo-input px-3 py-2 text-xs font-bold text-slate-700 outline-none"
          >
            <option value="featured">Sort: Featured</option>
            <option value="volume">Sort: Highest Volume</option>
            <option value="ending">Sort: Ending Soon</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "OPEN" | "RESOLVED" | "ALL")
            }
            className="rounded-xl skeuo-input px-3 py-2 text-xs font-bold text-slate-700 outline-none"
          >
            <option value="OPEN">Open</option>
            <option value="RESOLVED">Resolved</option>
            <option value="ALL">All Status</option>
          </select>
        </div>
      </div>

      {/* Markets Grid */}
      {filtered.length === 0 ? (
        markets.length > 0 ? (
          <div className="skeuo-card rounded-2xl p-12 text-center">
            <p className="text-sm font-semibold text-slate-700">
              No markets match your current filter.
            </p>
            <button
              onClick={() => {
                setCategory("All");
                setStatusFilter("ALL");
                setQuery("");
              }}
              className="skeuo-btn-neutral mt-4 rounded-xl px-4 py-2 text-xs font-bold text-slate-700"
            >
              Reset Filters
            </button>
          </div>
        ) : null
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((market, idx) => {
            const isOpen = market.status === "OPEN";
            const catStyle =
              CATEGORY_COLORS[market.category] ??
              "bg-slate-100 text-slate-700 border-slate-200";
            const delta = market.delta ?? 0;

            return (
              <div
                key={market.id}
                style={{ animationDelay: `${Math.min(idx * 50, 350)}ms` }}
                className="group skeuo-card skeuo-card-hover animate-fade-up flex flex-col justify-between rounded-2xl p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-bold shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] ${catStyle}`}
                    >
                      {market.category}
                    </span>

                    {market.status === "RESOLVED" ? (
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                          market.outcome === "YES"
                            ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                            : market.outcome === "NO"
                            ? "bg-rose-100 text-rose-800 border-rose-300"
                            : "bg-slate-200 text-slate-700 border-slate-300"
                        }`}
                      >
                        Resolved: {market.outcome}
                      </span>
                    ) : market.status === "CLOSED" ? (
                      <span className="rounded-full bg-amber-100 border border-amber-300 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                        Pending Settlement
                      </span>
                    ) : (
                      <div className="flex items-center gap-1 text-[11px] font-medium text-slate-500">
                        <Calendar className="h-3 w-3" />
                        {new Date(market.closes_at).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </div>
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
                  {/* Probability + Sparkline Row */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-2xl font-extrabold text-slate-900">
                        {market.yesPercent}%
                      </span>
                      <span className="text-xs font-semibold text-slate-500">chance</span>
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

                  {/* Recessed Skeuomorphic Probability Gauge */}
                  <div className="h-2.5 w-full overflow-hidden rounded-full skeuo-well p-0.5 flex">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-400 shadow-[0_0_6px_rgba(16,185,129,0.5)] transition-all duration-300"
                      style={{ width: `${market.yesPercent}%` }}
                    />
                  </div>

                  {/* Tactile Magnetic 3D Trade Buttons */}
                  {isOpen ? (
                    <div className="grid grid-cols-2 gap-2.5 pt-1">
                      <MagneticButton
                        onClick={() => setTradeTarget({ market, side: "YES" })}
                        className="skeuo-btn-yes rounded-xl py-2 text-xs font-extrabold"
                      >
                        Buy Yes · {market.yesPercent}¢
                      </MagneticButton>
                      <MagneticButton
                        onClick={() => setTradeTarget({ market, side: "NO" })}
                        className="skeuo-btn-no rounded-xl py-2 text-xs font-extrabold"
                      >
                        Buy No · {market.noPercent}¢
                      </MagneticButton>
                    </div>
                  ) : (
                    <Link
                      href={`/markets/${market.id}`}
                      className="skeuo-btn-neutral flex items-center justify-center gap-1 w-full rounded-xl text-slate-700 py-2 text-xs font-bold"
                    >
                      View Market Result
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  )}

                  <div className="flex items-center justify-between pt-2.5 border-t border-slate-200/80 text-[11px] font-medium text-slate-500">
                    <span className="flex items-center gap-1">
                      <TrendingUp className="h-3 w-3 text-slate-400" />
                      {Math.round(market.volume_points).toLocaleString()} pts vol
                    </span>
                    <span className="flex items-center gap-1">
                      <Users className="h-3 w-3 text-slate-400" />
                      {market.traders_count} traders
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* How It Works Strip */}
      <div className="skeuo-card rounded-2xl p-5 sm:p-6">
        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-blue-700 mb-3">
          <Sparkles className="h-4 w-4" />
          How DELPHI Works
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs sm:text-sm">
          <div className="rounded-xl skeuo-well p-4">
            <div className="font-bold text-slate-900 mb-1">1. Phone + Telegram OTP</div>
            <p className="text-slate-600 text-xs">
              Verify with your Ethiopian +251 number and receive 1,000 free points to start predicting.
            </p>
          </div>
          <div className="rounded-xl skeuo-well p-4">
            <div className="font-bold text-slate-900 mb-1">2. Trade YES / NO Shares</div>
            <p className="text-slate-600 text-xs">
              Buy YES or NO at live AMM odds. Sell anytime before the market closes.
            </p>
          </div>
          <div className="rounded-xl skeuo-well p-4">
            <div className="font-bold text-slate-900 mb-1">3. Automatic Settlement</div>
            <p className="text-slate-600 text-xs">
              Every winning share pays 1.00 pt directly to your wallet when the outcome is resolved.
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
