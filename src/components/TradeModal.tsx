"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, CheckCircle2, X } from "lucide-react";
import { quoteBuy } from "@/lib/amm";
import { useAuth } from "./AuthProvider";
import { MagneticButton } from "./MagneticButton";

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
  const [amountStr, setAmountStr] = useState("50");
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
        `Bought ${data.sharesAmount.toFixed(2)} ${side} shares for ${data.pointsAmount} pts`
      );
    } catch {
      setError("Network error while placing trade.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl skeuo-card overflow-hidden animate-fade-up">
        <div className="skeuo-dark-console flex items-start justify-between gap-3 px-5 py-4 text-white">
          <div>
            <span className="inline-block rounded-md bg-white/10 border border-white/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-blue-200 mb-1.5">
              {market.category}
            </span>
            <h3 className="text-sm font-bold leading-snug text-white">
              {market.title}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 shrink-0"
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
                  : "skeuo-btn-neutral text-emerald-700"
              }`}
            >
              <span>Buy YES</span>
              <span>{market.yesPercent}¢</span>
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
                  : "skeuo-btn-neutral text-rose-700"
              }`}
            >
              <span>Buy NO</span>
              <span>{market.noPercent}¢</span>
            </button>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
              <span className="font-bold uppercase tracking-wider text-slate-600">
                Wager Amount
              </span>
              {user && (
                <span>
                  Balance:{" "}
                  <strong className="text-slate-900">
                    {user.points_balance.toLocaleString()} pts
                  </strong>
                </span>
              )}
            </div>
            <div className="relative">
              <input
                type="number"
                min={5}
                step="1"
                value={amountStr}
                onChange={(e) => {
                  setAmountStr(e.target.value);
                  setSuccessMsg(null);
                }}
                className="w-full rounded-xl skeuo-input px-3.5 py-2.5 pr-14 text-base font-bold text-slate-900 outline-none"
              />
              <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                PTS
              </span>
            </div>
            <div className="mt-2 flex gap-1.5">
              {[10, 25, 50, 100, 250].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAmountStr(String(preset))}
                  className="skeuo-btn-neutral flex-1 rounded-lg py-1.5 text-xs font-bold text-slate-700"
                >
                  +{preset}
                </button>
              ))}
            </div>
          </div>

          {quote && (
            <div className="rounded-xl skeuo-well p-3.5 space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Avg price</span>
                <span className="font-mono font-semibold text-slate-900">
                  {(quote.avgPrice * 100).toFixed(1)}¢ / share
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Est. shares</span>
                <span className="font-mono font-bold text-slate-900">
                  {quote.sharesOut.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between text-slate-700 pt-1.5 border-t border-slate-300/70">
                <span className="font-semibold">Potential payout (if {side})</span>
                <span className="font-mono font-extrabold text-emerald-700">
                  {quote.potentialPayout.toFixed(2)} pts (+{quote.potentialProfit.toFixed(2)})
                </span>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          {successMsg && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-medium text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <MagneticButton
            type="submit"
            disabled={submitting || amount < 5}
            className={`w-full rounded-xl py-3 text-sm font-bold disabled:opacity-50 ${
              side === "YES" ? "skeuo-btn-yes" : "skeuo-btn-no"
            }`}
          >
            {!user
              ? "Sign in with Phone to Trade"
              : submitting
              ? "Placing Order..."
              : `Confirm ${side} · ${amount} pts`}
          </MagneticButton>

          <Link
            href={`/markets/${market.id}`}
            className="flex items-center justify-center gap-1 text-xs font-bold text-blue-600 hover:text-blue-700"
          >
            Open full market terminal
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </form>
      </div>
    </div>
  );
}
