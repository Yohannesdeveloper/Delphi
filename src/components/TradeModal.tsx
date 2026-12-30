"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { quoteBuy } from "@/lib/amm";
import { useAuth } from "./AuthProvider";

export interface MarketDTO {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  resolution_source: string;
  closes_at: string;
  status: string;
  outcome: string | null;
  yes_pool: number;
  no_pool: number;
  volume_points: number;
  traders_count: number;
  featured: number;
  image_url?: string | null;
  yesProb: number;
  noProb: number;
  yesPercent: number;
  noPercent: number;
}

export function TradeModal({
  market,
  initialSide,
  onClose,
  onTraded,
}: {
  market: MarketDTO;
  initialSide: "YES" | "NO";
  onClose: () => void;
  onTraded: (updatedMarket: MarketDTO) => void;
}) {
  const { user, refreshUser, openAuthModal } = useAuth();
  const [side, setSide] = useState<"YES" | "NO">(initialSide);
  const [amountStr, setAmountStr] = useState("500");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const amount = Number(amountStr) || 0;

  const quote = useMemo(() => {
    if (amount <= 0) return null;
    try {
      return quoteBuy(
        { yesPool: market.yes_pool, noPool: market.no_pool },
        side,
        amount
      );
    } catch {
      return null;
    }
  }, [market.yes_pool, market.no_pool, side, amount]);

  async function handleBuy(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      openAuthModal();
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch(`/api/markets/${market.id}/trade`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "BUY",
          side,
          amount,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Trade failed");
        return;
      }
      await refreshUser();
      onTraded(data.market);
      setSuccessMsg(
        `Bought ${data.sharesAmount.toFixed(2)} ${side} shares for ${data.pointsAmount} ETB`
      );
    } catch {
      setError("Network error while placing trade.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl skeuo-card overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200/80 dark:border-zinc-800">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              {market.category}
            </span>
            <h3 className="text-sm font-bold leading-snug text-slate-900 dark:text-white mt-0.5">
              {market.title}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white shrink-0"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleBuy} className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setSide("YES");
                setSuccessMsg(null);
              }}
              className={`rounded-xl py-2.5 px-3 text-sm font-bold flex items-center justify-between ${
                side === "YES"
                  ? "skeuo-btn-yes"
                  : "skeuo-btn-neutral text-emerald-700 dark:text-emerald-400"
              }`}
            >
              <span>Yes</span>
              <span>{(market.yesPercent / 100).toFixed(2)} ETB</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSide("NO");
                setSuccessMsg(null);
              }}
              className={`rounded-xl py-2.5 px-3 text-sm font-bold flex items-center justify-between ${
                side === "NO"
                  ? "skeuo-btn-no"
                  : "skeuo-btn-neutral text-rose-700 dark:text-rose-400"
              }`}
            >
              <span>No</span>
              <span>{(market.noPercent / 100).toFixed(2)} ETB</span>
            </button>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400 mb-1.5">
              <span className="font-semibold text-slate-700 dark:text-zinc-300">
                Amount (ETB)
              </span>
              {user && (
                <span>
                  Balance:{" "}
                  <strong className="text-slate-900 dark:text-white">
                    {user.points_balance.toLocaleString()} ETB
                  </strong>
                </span>
              )}
            </div>
            <input
              type="number"
              min={50}
              step="1"
              value={amountStr}
              onChange={(e) => {
                setAmountStr(e.target.value);
                setSuccessMsg(null);
              }}
              className="w-full rounded-xl skeuo-input px-3.5 py-2.5 text-base font-bold text-slate-900 dark:text-white outline-none"
            />
            <div className="mt-2 flex gap-1.5">
              {[100, 250, 500, 1000, 2500].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAmountStr(String(preset))}
                  className="skeuo-btn-neutral flex-1 rounded-lg py-1.5 text-xs font-semibold text-slate-700 dark:text-zinc-200"
                >
                  +{preset}
                </button>
              ))}
            </div>
          </div>

          {quote && (
            <div className="rounded-xl skeuo-well p-3.5 space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-600 dark:text-zinc-400">
                <span>Avg price</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white">
                  {quote.avgPrice.toFixed(2)} ETB
                </span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-zinc-400">
                <span>Estimated shares</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {quote.sharesOut.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between text-slate-700 dark:text-zinc-300 pt-1.5 border-t border-slate-300/70 dark:border-zinc-800">
                <span className="font-semibold">Potential payout</span>
                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                  {quote.potentialPayout.toFixed(2)} ETB
                </span>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {successMsg && (
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 px-3 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-300">
              {successMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || amount < 50}
            className={`w-full rounded-xl py-2.5 text-sm font-bold disabled:opacity-50 ${
              side === "YES" ? "skeuo-btn-yes" : "skeuo-btn-no"
            }`}
          >
            {!user
              ? "Sign in to Trade"
              : submitting
              ? "Placing order..."
              : `Buy ${side} · ${amount} ETB`}
          </button>

          <Link
            href={`/markets/${market.id}`}
            className="block text-center text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white"
          >
            View market details
          </Link>
        </form>
      </div>
    </div>
  );
}
