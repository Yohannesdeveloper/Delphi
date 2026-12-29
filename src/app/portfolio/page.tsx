"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Coins,
  PlusCircle,
  Trophy,
  Wallet,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";

interface PortfolioData {
  summary: {
    pointsBalance: number;
    openPositionsValue: number;
    totalEquity: number;
    activeCount: number;
  };
  positions: Array<{
    id: string;
    market_id: string;
    market_title: string;
    market_category: string;
    market_status: string;
    market_outcome: string | null;
    side: "YES" | "NO";
    shares: number;
    avg_cost: number;
    total_cost: number;
    settled: number;
    payout: number;
    currentPrice: number;
    currentValue: number;
    unrealizedPnl: number;
  }>;
  trades: Array<{
    id: string;
    market_id: string;
    market_title: string;
    side: "YES" | "NO";
    action: "BUY" | "SELL";
    points_amount: number;
    shares_amount: number;
    price_per_share: number;
    created_at: string;
  }>;
  walletTransactions: Array<{
    id: string;
    type: string;
    amount: number;
    balance_after: number;
    note: string;
    created_at: string;
  }>;
}

export default function PortfolioPage() {
  const { user, loading: authLoading, refreshUser, openAuthModal } = useAuth();
  const [data, setData] = useState<PortfolioData | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"positions" | "trades" | "wallet">("positions");
  const [toppingUp, setToppingUp] = useState(false);

  const loadPortfolio = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    try {
      const res = await fetch("/api/portfolio", { cache: "no-store" });
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading) {
      loadPortfolio();
    }
  }, [authLoading, loadPortfolio]);

  async function handleTopup() {
    setToppingUp(true);
    try {
      const res = await fetch("/api/wallet/topup", { method: "POST" });
      if (res.ok) {
        await refreshUser();
        await loadPortfolio();
      }
    } finally {
      setToppingUp(false);
    }
  }

  if (!authLoading && !user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="skeuo-card rounded-2xl p-8">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-b from-blue-500 to-blue-700 text-white shadow-lg">
            <Wallet className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-extrabold text-slate-900">
            Your DELPHI Wallet &amp; Portfolio
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Sign in with your Ethiopian phone number to view your points balance, active positions, and settlement payouts.
          </p>
          <button
            onClick={openAuthModal}
            className="skeuo-btn-primary mt-6 rounded-xl px-6 py-2.5 text-sm font-bold text-white"
          >
            Sign In / Register
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="skeuo-dark-console rounded-2xl p-5 sm:p-6 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-widest text-amber-400 mb-1">
            TRADER VAULT
          </div>
          <h1 className="text-2xl font-extrabold">Wallet &amp; Portfolio</h1>
          <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
            {user?.display_name} · {user?.phone}
          </p>
        </div>
        <button
          onClick={handleTopup}
          disabled={toppingUp}
          className="skeuo-btn-yes inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold disabled:opacity-50"
        >
          <PlusCircle className="h-4 w-4" />
          {toppingUp ? "Adding..." : "Claim +500 Points"}
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="skeuo-card rounded-2xl p-4">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Available Points
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-amber-700">
            {data ? data.summary.pointsBalance.toLocaleString() : "—"}
          </div>
        </div>
        <div className="skeuo-card rounded-2xl p-4">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Positions Value
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-slate-900">
            {data ? data.summary.openPositionsValue.toLocaleString() : "—"}
          </div>
        </div>
        <div className="skeuo-card rounded-2xl p-4">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Total Equity
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-blue-600">
            {data ? data.summary.totalEquity.toLocaleString() : "—"} pts
          </div>
        </div>
        <div className="skeuo-card rounded-2xl p-4">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Active Positions
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-emerald-600">
            {data ? data.summary.activeCount : "—"}
          </div>
        </div>
      </div>

      {/* Portfolio Allocation Bar */}
      {data && data.summary.totalEquity > 0 && (() => {
        const yesVal = data.positions
          .filter((p) => !p.settled && p.side === "YES")
          .reduce((s, p) => s + p.currentValue, 0);
        const noVal = data.positions
          .filter((p) => !p.settled && p.side === "NO")
          .reduce((s, p) => s + p.currentValue, 0);
        const total = data.summary.totalEquity;
        const cashPct = Math.round((data.summary.pointsBalance / total) * 100);
        const yesPct = Math.round((yesVal / total) * 100);
        const noPct = Math.max(0, 100 - cashPct - yesPct);
        return (
          <div className="skeuo-card rounded-2xl p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
              <span className="uppercase tracking-wider text-slate-600">
                Capital Allocation
              </span>
              <div className="flex flex-wrap items-center gap-4 text-[11px]">
                <span className="flex items-center gap-1.5 text-amber-700">
                  <span className="h-2 w-2 rounded-full bg-amber-500" />
                  Cash {cashPct}%
                </span>
                <span className="flex items-center gap-1.5 text-emerald-700">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  YES {yesPct}%
                </span>
                <span className="flex items-center gap-1.5 text-rose-700">
                  <span className="h-2 w-2 rounded-full bg-rose-500" />
                  NO {noPct}%
                </span>
              </div>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full skeuo-well p-0.5 flex gap-0.5">
              {cashPct > 0 && (
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-400 to-amber-500 transition-all duration-300"
                  style={{ width: `${cashPct}%` }}
                />
              )}
              {yesPct > 0 && (
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-emerald-600 transition-all duration-300"
                  style={{ width: `${yesPct}%` }}
                />
              )}
              {noPct > 0 && (
                <div
                  className="h-full rounded-full bg-gradient-to-r from-rose-400 to-rose-600 transition-all duration-300"
                  style={{ width: `${noPct}%` }}
                />
              )}
            </div>
          </div>
        );
      })()}

      {/* Recessed Tabs */}
      <div className="inline-flex gap-1 rounded-xl skeuo-well p-1">
        {(
          [
            { id: "positions", label: "Positions" },
            { id: "trades", label: "Trade History" },
            { id: "wallet", label: "Wallet Ledger" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`rounded-lg px-4 py-2 text-xs sm:text-sm font-bold transition ${
              tab === t.id
                ? "bg-white text-slate-900 shadow-[0_1px_3px_rgba(15,23,42,0.14),inset_0_1px_0_#fff]"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="h-48 animate-pulse rounded-2xl skeuo-card" />
      ) : !data ? null : tab === "positions" ? (
        <div className="space-y-3">
          {data.positions.length === 0 ? (
            <div className="skeuo-card rounded-2xl p-10 text-center">
              <p className="text-sm font-medium text-slate-600">You have no positions yet.</p>
              <Link
                href="/"
                className="skeuo-btn-primary mt-4 inline-block rounded-xl px-4 py-2 text-xs font-bold text-white"
              >
                Explore Open Markets
              </Link>
            </div>
          ) : (
            data.positions.map((pos) => (
              <Link
                key={pos.id}
                href={`/markets/${pos.market_id}`}
                className="block skeuo-card skeuo-card-hover rounded-2xl p-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                          pos.side === "YES"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-rose-100 text-rose-800"
                        }`}
                      >
                        {pos.side}
                      </span>
                      <span className="text-xs font-medium text-slate-500">
                        {pos.market_category}
                      </span>
                      {pos.settled === 1 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                          <Trophy className="h-3 w-3 text-amber-600" />
                          Settled ({pos.market_outcome})
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-bold text-slate-900">
                      {pos.market_title}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      {pos.shares.toFixed(2)} shares · Avg {(pos.avg_cost * 100).toFixed(1)}¢ ·
                      Cost {pos.total_cost.toFixed(1)} pts
                    </div>
                  </div>
                  <div className="text-left sm:text-right shrink-0">
                    <div className="text-sm font-extrabold text-slate-900">
                      {pos.settled
                        ? `Payout: ${pos.payout.toFixed(2)}`
                        : `${pos.currentValue.toFixed(2)}`}{" "}
                      pts
                    </div>
                    <div
                      className={`text-xs font-bold ${
                        pos.unrealizedPnl >= 0 ? "text-emerald-600" : "text-rose-600"
                      }`}
                    >
                      {pos.unrealizedPnl >= 0 ? "+" : ""}
                      {pos.unrealizedPnl.toFixed(2)} pts
                    </div>
                  </div>
                </div>
              </Link>
            ))
          )}
        </div>
      ) : tab === "trades" ? (
        <div className="skeuo-card rounded-2xl divide-y divide-slate-200/80">
          {data.trades.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">No trades recorded yet.</p>
          ) : (
            data.trades.map((t) => (
              <div key={t.id} className="flex items-center justify-between p-4 text-xs sm:text-sm">
                <div>
                  <div className="font-bold text-slate-900">{t.market_title}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {t.action} {t.shares_amount.toFixed(2)} {t.side} @{" "}
                    {(t.price_per_share * 100).toFixed(1)}¢ ·{" "}
                    {new Date(t.created_at).toLocaleString()}
                  </div>
                </div>
                <div className="font-mono font-bold text-slate-900 shrink-0 ml-3">
                  {t.points_amount.toFixed(1)} pts
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="skeuo-card rounded-2xl divide-y divide-slate-200/80">
          {data.walletTransactions.map((tx) => (
            <div key={tx.id} className="flex items-center justify-between p-4 text-xs sm:text-sm">
              <div className="flex items-center gap-3">
                <div
                  className={`h-8 w-8 rounded-full flex items-center justify-center shrink-0 ${
                    tx.amount >= 0
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-slate-200 text-slate-700"
                  }`}
                >
                  {tx.amount >= 0 ? (
                    <ArrowDownLeft className="h-4 w-4" />
                  ) : (
                    <ArrowUpRight className="h-4 w-4" />
                  )}
                </div>
                <div>
                  <div className="font-semibold text-slate-900">{tx.note}</div>
                  <div className="text-xs text-slate-500 flex items-center gap-2">
                    <Coins className="h-3 w-3" />
                    {tx.type} · {new Date(tx.created_at).toLocaleString()}
                  </div>
                </div>
              </div>
              <div className="text-right shrink-0 ml-3">
                <div
                  className={`font-mono font-extrabold ${
                    tx.amount >= 0 ? "text-emerald-600" : "text-slate-900"
                  }`}
                >
                  {tx.amount >= 0 ? "+" : ""}
                  {tx.amount.toFixed(2)} pts
                </div>
                <div className="text-[11px] text-slate-500">
                  Bal: {tx.balance_after.toFixed(2)}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
