"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
} from "lucide-react";
import { quoteBuy, quoteSell } from "@/lib/amm";
import { useRealtimeSync } from "@/lib/supabase-browser";
import { useAuth } from "@/components/AuthProvider";
import { PricePoint, ProbabilityChart } from "@/components/ProbabilityChart";
import { MarketDTO } from "@/components/TradeModal";

interface TradeItem {
  id: string;
  side: "YES" | "NO";
  action: "BUY" | "SELL";
  points_amount: number;
  shares_amount: number;
  price_per_share: number;
  created_at: string;
  display_name: string;
}

interface PositionItem {
  id: string;
  side: "YES" | "NO";
  shares: number;
  avg_cost: number;
  total_cost: number;
  settled: number;
  payout: number;
}

export default function MarketDetailPage() {
  const params = useParams<{ id: string }>();
  const marketId = params.id;
  const { user, refreshUser, openAuthModal } = useAuth();

  const [market, setMarket] = useState<MarketDTO | null>(null);
  const [recentTrades, setRecentTrades] = useState<TradeItem[]>([]);
  const [priceHistory, setPriceHistory] = useState<PricePoint[]>([]);
  const [positions, setPositions] = useState<PositionItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [action, setAction] = useState<"BUY" | "SELL">("BUY");
  const [side, setSide] = useState<"YES" | "NO">("YES");
  const [amountStr, setAmountStr] = useState("500");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadMarket = useCallback(async () => {
    try {
      const res = await fetch(`/api/markets/${marketId}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setMarket(data.market);
        setRecentTrades(data.recentTrades ?? []);
        setPriceHistory(data.priceHistory ?? []);
        setPositions(data.userPositions ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [marketId]);

  useEffect(() => {
    loadMarket();
  }, [loadMarket, user?.id]);

  useRealtimeSync(
    `market_${marketId}`,
    [
      { table: "markets", filter: `id=eq.${marketId}` },
      { table: "trades", filter: `market_id=eq.${marketId}` },
      { table: "market_price_history", filter: `market_id=eq.${marketId}` },
      { table: "positions", filter: `market_id=eq.${marketId}` },
    ],
    loadMarket,
    Boolean(marketId),
    5000
  );

  const activePosition = positions.find((p) => p.side === side && p.shares > 0);
  const amount = Number(amountStr) || 0;

  const quote = useMemo(() => {
    if (!market || amount <= 0) return null;
    try {
      if (action === "BUY") {
        return {
          type: "BUY" as const,
          data: quoteBuy(
            { yesPool: market.yes_pool, noPool: market.no_pool },
            side,
            amount
          ),
        };
      }
      if (!activePosition || amount > activePosition.shares) return null;
      return {
        type: "SELL" as const,
        data: quoteSell(
          { yesPool: market.yes_pool, noPool: market.no_pool },
          side,
          amount
        ),
      };
    } catch {
      return null;
    }
  }, [market, action, side, amount, activePosition]);

  async function handleTrade(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      openAuthModal();
      return;
    }
    if (!market) return;
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);

    try {
      const res = await fetch(`/api/markets/${market.id}/trade`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, side, amount }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Trade failed");
        return;
      }
      await refreshUser();
      await loadMarket();
      setSuccessMsg(
        action === "BUY"
          ? `Bought ${data.sharesAmount.toFixed(2)} ${side} shares for ${data.pointsAmount} ETB.`
          : `Sold ${data.sharesAmount.toFixed(2)} ${side} shares for ${data.pointsAmount} ETB.`
      );
    } catch {
      setError("Network error while placing trade.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8">
        <div className="h-64 animate-pulse rounded-2xl skeuo-card" />
      </div>
    );
  }

  if (!market) {
    return (
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 text-center">
        <h1 className="text-lg font-bold text-slate-900">Market not found</h1>
        <Link href="/" className="mt-3 inline-block text-sm font-semibold text-blue-600">
          ← Back to markets
        </Link>
      </div>
    );
  }

  const isOpen = market.status === "OPEN";

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-6 sm:py-8">
      <Link
        href="/"
        className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        All Markets
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Market Info & Activity */}
        <div className="lg:col-span-2 space-y-6">
          <div className="skeuo-card rounded-2xl p-5 sm:p-6">
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <span className="rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                {market.category}
              </span>
              {market.status === "RESOLVED" ? (
                <span
                  className={`rounded-full px-3 py-0.5 text-xs font-bold ${
                    market.outcome === "YES"
                      ? "bg-emerald-100 text-emerald-700"
                      : market.outcome === "NO"
                      ? "bg-rose-100 text-rose-700"
                      : "bg-slate-200 text-slate-700"
                  }`}
                >
                  Resolved: {market.outcome}
                </span>
              ) : (
                <span className="text-xs text-slate-500">
                  Closes{" "}
                  {new Date(market.closes_at).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </span>
              )}
            </div>

            <div className="flex items-start gap-3">
              {market.image_url && (
                <img
                  src={market.image_url}
                  alt=""
                  className="h-12 w-12 rounded-xl object-cover border border-white/60 dark:border-zinc-800 shrink-0 mt-0.5"
                />
              )}
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 leading-snug">
                {market.title}
              </h1>
            </div>

            {/* Big probability bar */}
            <div className="mt-6 rounded-xl skeuo-well p-4">
              <div className="flex items-end justify-between mb-2">
                <div>
                  <div className="text-xs font-medium text-slate-500">YES Chance</div>
                  <div className="text-3xl font-bold text-emerald-600">
                    {market.yesPercent}%
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-medium text-slate-500">NO Chance</div>
                  <div className="text-3xl font-bold text-rose-600">
                    {market.noPercent}%
                  </div>
                </div>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-rose-200 flex">
                <div
                  className="h-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${market.yesPercent}%` }}
                />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-500">
                <span>{Math.round(market.volume_points).toLocaleString()} ETB volume</span>
                <span>{market.traders_count} traders</span>
                <span className="font-mono text-[11px]">
                  Liquidity: {Math.round(market.yes_pool + market.no_pool).toLocaleString()} shares
                </span>
              </div>
            </div>

            <div className="mt-5">
              <ProbabilityChart history={priceHistory} />
            </div>

            {/* Rules & Resolution Source */}
            <div className="mt-6 space-y-3 border-t border-slate-100 pt-5">
              <h2 className="text-sm font-semibold text-slate-900">
                Description
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">{market.description}</p>
              <div className="rounded-xl skeuo-well px-3.5 py-2.5 text-xs text-slate-600">
                <strong className="text-slate-800">Resolution Source:</strong>{" "}
                {market.resolution_source}
              </div>
            </div>
          </div>

          {/* User's Position on this Market */}
          {positions.length > 0 && (
            <div className="skeuo-card rounded-2xl p-5">
              <h2 className="text-sm font-semibold text-slate-900 mb-3">
                Your Position
              </h2>
              <div className="space-y-2">
                {positions.map((pos) => (
                  <div
                    key={pos.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl skeuo-well px-4 py-3 text-sm"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`rounded-md px-2 py-0.5 text-xs font-bold ${
                          pos.side === "YES"
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                            : "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                        }`}
                      >
                        {pos.side}
                      </span>
                      <span className="font-semibold text-slate-900">
                        {pos.shares.toFixed(2)} shares
                      </span>
                      <span className="text-xs text-slate-500">
                        Avg {pos.avg_cost.toFixed(2)} ETB · Cost {pos.total_cost.toFixed(1)} ETB
                      </span>
                    </div>
                    {isOpen && (
                      <button
                        onClick={() => {
                          setAction("SELL");
                          setSide(pos.side);
                          setAmountStr(String(Math.floor(pos.shares * 100) / 100));
                        }}
                        className="skeuo-btn-neutral rounded-lg px-3 py-1 text-xs font-semibold"
                      >
                        Sell Shares
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Recent Trades */}
          <div className="skeuo-card rounded-2xl p-5">
            <h2 className="text-sm font-semibold text-slate-900 mb-3">
              Recent Activity
            </h2>
            {recentTrades.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                No trades yet. Be the first to predict!
              </p>
            ) : (
              <div className="divide-y divide-slate-200/80 dark:divide-zinc-800">
                {recentTrades.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-slate-800">
                        {t.display_name}
                      </span>
                      <span className="text-slate-500">
                        {t.action === "BUY" ? "bought" : "sold"}
                      </span>
                      <span
                        className={`font-bold ${
                          t.side === "YES" ? "text-emerald-600" : "text-rose-600"
                        }`}
                      >
                        {t.shares_amount.toFixed(1)} {t.side}
                      </span>
                    </div>
                    <div className="text-right font-mono text-slate-600">
                      {t.points_amount.toFixed(1)} ETB @ {t.price_per_share.toFixed(2)} ETB
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Trade Ticket */}
        <div className="lg:col-span-1">
          <div className="sticky top-24 skeuo-card rounded-2xl p-5">
            {!isOpen ? (
              <div className="text-center py-6 space-y-2">
                <div className="text-sm font-bold text-slate-900">
                  Trading Closed
                </div>
                <p className="text-xs text-slate-500">
                  {market.status === "RESOLVED"
                    ? `This market resolved to ${market.outcome}. All winning positions have been automatically settled.`
                    : "This market is awaiting admin resolution."}
                </p>
              </div>
            ) : (
              <form onSubmit={handleTrade} className="space-y-4">
                <div className="flex rounded-xl skeuo-well p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setAction("BUY");
                      setAmountStr("500");
                      setError(null);
                      setSuccessMsg(null);
                    }}
                    className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition ${
                      action === "BUY"
                        ? "bg-white text-slate-900 dark:bg-zinc-900 dark:text-white shadow-xs"
                        : "text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white"
                    }`}
                  >
                    Buy
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAction("SELL");
                      const pos = positions.find((p) => p.side === side);
                      setAmountStr(pos ? String(Math.floor(pos.shares * 100) / 100) : "0");
                      setError(null);
                      setSuccessMsg(null);
                    }}
                    className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition ${
                      action === "SELL"
                        ? "bg-white text-slate-900 dark:bg-zinc-900 dark:text-white shadow-xs"
                        : "text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white"
                    }`}
                  >
                    Sell
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSide("YES")}
                    className={`rounded-xl py-2.5 px-3 text-sm font-bold flex items-center justify-between ${
                      side === "YES"
                        ? "skeuo-btn-yes"
                        : "skeuo-btn-neutral text-emerald-700"
                    }`}
                  >
                    <span>YES</span>
                    <span>{(market.yesPercent / 100).toFixed(2)} ETB</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSide("NO")}
                    className={`rounded-xl py-2.5 px-3 text-sm font-bold flex items-center justify-between ${
                      side === "NO"
                        ? "skeuo-btn-no"
                        : "skeuo-btn-neutral text-rose-700"
                    }`}
                  >
                    <span>NO</span>
                    <span>{(market.noPercent / 100).toFixed(2)} ETB</span>
                  </button>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
                    <span>{action === "BUY" ? "Amount (ETB)" : "Shares to Sell"}</span>
                    {action === "BUY" && user && (
                      <span>Bal: {user.points_balance.toLocaleString()} ETB</span>
                    )}
                    {action === "SELL" && (
                      <span>Owned: {activePosition ? activePosition.shares.toFixed(2) : "0"}</span>
                    )}
                  </div>
                  <input
                    type="number"
                    min={action === "BUY" ? 50 : 0.01}
                    step="any"
                    value={amountStr}
                    onChange={(e) => setAmountStr(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base font-semibold text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
                  />
                  {action === "BUY" && (
                    <div className="mt-2 flex gap-1.5">
                      {[100, 250, 500, 1000, 2500].map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setAmountStr(String(v))}
                          className="flex-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 py-1 text-xs font-medium text-slate-700"
                        >
                          +{v}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {quote && quote.type === "BUY" && (
                  <div className="rounded-xl skeuo-well p-3 space-y-1.5 text-xs">
                    <div className="flex justify-between text-slate-600">
                      <span>Avg price</span>
                      <span className="font-mono font-medium text-slate-900">
                        {quote.data.avgPrice.toFixed(2)} ETB
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Est. shares</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {quote.data.sharesOut.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Post-trade {side} odds</span>
                      <span className="font-mono font-semibold text-blue-700">
                        {Math.round(
                          (side === "YES" ? quote.data.newYesProb : quote.data.newNoProb) * 100
                        )}
                        %
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-600 pt-1 border-t border-slate-300/70">
                      <span>Max payout</span>
                      <span className="font-mono font-bold text-emerald-700">
                        {quote.data.potentialPayout.toFixed(2)} ETB
                      </span>
                    </div>
                  </div>
                )}

                {quote && quote.type === "SELL" && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5 text-xs">
                    <div className="flex justify-between text-slate-600">
                      <span>Avg sell price</span>
                      <span className="font-mono font-medium text-slate-900">
                        {quote.data.avgPrice.toFixed(2)} ETB
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>You receive</span>
                      <span className="font-mono font-bold text-slate-900">
                        {quote.data.pointsOut.toFixed(2)} ETB
                      </span>
                    </div>
                  </div>
                )}

                {error && (
                  <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
                    {error}
                  </div>
                )}

                {successMsg && (
                  <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-300">
                    {successMsg}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || amount <= 0}
                  className={`w-full rounded-xl py-3 text-sm font-bold disabled:opacity-50 ${
                    side === "YES" ? "skeuo-btn-yes" : "skeuo-btn-no"
                  }`}
                >
                  {!user
                    ? "Sign in to Trade"
                    : submitting
                    ? "Processing..."
                    : `${action === "BUY" ? "Buy" : "Sell"} ${side}`}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
