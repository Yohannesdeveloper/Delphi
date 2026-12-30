"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRealtimeSync } from "@/lib/supabase-browser";
import { useAuth } from "@/components/AuthProvider";
import { TopUpModal } from "@/components/TopUpModal";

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

interface DepositItem {
  id: string;
  method: "TELEBIRR" | "CBE";
  amount_etb: number;
  points_amount: number;
  reference_text: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  admin_note: string | null;
  created_at: string;
}

export default function PortfolioPage() {
  const { user, loading: authLoading, refreshUser, openAuthModal } = useAuth();
  const [data, setData] = useState<PortfolioData | null>(null);
  const [deposits, setDeposits] = useState<DepositItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"positions" | "trades" | "deposits" | "wallet">("positions");
  const [topUpOpen, setTopUpOpen] = useState(false);

  const loadPortfolio = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    try {
      const [pRes, dRes] = await Promise.all([
        fetch("/api/portfolio", { cache: "no-store" }),
        fetch("/api/deposits", { cache: "no-store" }),
      ]);
      if (pRes.ok) {
        setData(await pRes.json());
      }
      if (dRes.ok) {
        const dJson = await dRes.json();
        setDeposits(dJson.deposits ?? []);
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

  useRealtimeSync(
    "portfolio_live",
    user
      ? [
          { table: "positions", filter: `user_id=eq.${user.id}` },
          { table: "deposits", filter: `user_id=eq.${user.id}` },
          { table: "wallet_transactions", filter: `user_id=eq.${user.id}` },
          { table: "markets" },
        ]
      : [],
    loadPortfolio,
    Boolean(user),
    5000
  );

  if (!authLoading && !user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="skeuo-card rounded-2xl p-8">
          <h1 className="text-xl font-bold text-slate-900">Wallet &amp; Portfolio</h1>
          <p className="mt-2 text-sm text-slate-600">
            Sign in with your phone number to view your points balance, active positions, and deposits.
          </p>
          <button
            onClick={openAuthModal}
            className="skeuo-btn-primary mt-6 rounded-xl px-6 py-2.5 text-sm font-bold text-white"
          >
            Sign In
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-5 space-y-4">
      <div className="skeuo-card rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {user?.display_name ? `Welcome, ${user.display_name}` : "Wallet & Portfolio"}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Wallet &amp; Portfolio · {user?.phone}
          </p>
        </div>
        <button
          onClick={() => setTopUpOpen(true)}
          className="skeuo-btn-primary rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold"
        >
          + Top Up ETB
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="skeuo-card rounded-2xl p-4">
          <div className="text-xs font-semibold text-slate-500">Available ETB</div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900">
            {data ? data.summary.pointsBalance.toLocaleString() : "—"}
          </div>
        </div>
        <div className="skeuo-card rounded-2xl p-4">
          <div className="text-xs font-semibold text-slate-500">Positions value</div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900">
            {data ? data.summary.openPositionsValue.toLocaleString() : "—"}
          </div>
        </div>
        <div className="skeuo-card rounded-2xl p-4">
          <div className="text-xs font-semibold text-slate-500">Total equity</div>
          <div className="mt-1.5 text-2xl font-bold text-blue-600 dark:text-blue-400">
            {data ? data.summary.totalEquity.toLocaleString() : "—"} ETB
          </div>
        </div>
        <div className="skeuo-card rounded-2xl p-4">
          <div className="text-xs font-semibold text-slate-500">Active positions</div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900">
            {data ? data.summary.activeCount : "—"}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="inline-flex flex-wrap gap-1 rounded-xl skeuo-well p-1">
        {(
          [
            { id: "positions", label: "Positions" },
            { id: "trades", label: "Trade History" },
            { id: "deposits", label: `Deposits (${deposits.length})` },
            { id: "wallet", label: "Wallet Ledger" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`rounded-lg px-3.5 py-2 text-xs sm:text-sm font-bold transition ${
              tab === t.id
                ? "bg-white text-slate-900 dark:bg-zinc-900 dark:text-white shadow-xs"
                : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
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
                Browse Markets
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
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                            : "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                        }`}
                      >
                        {pos.side}
                      </span>
                      <span className="text-xs font-medium text-slate-500">
                        {pos.market_category}
                      </span>
                      {pos.settled === 1 && (
                        <span className="rounded-full bg-slate-200 dark:bg-zinc-800 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
                          Settled ({pos.market_outcome})
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-bold text-slate-900">
                      {pos.market_title}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      {pos.shares.toFixed(2)} shares · Avg {pos.avg_cost.toFixed(2)} ETB ·
                      Cost {pos.total_cost.toFixed(1)} ETB
                    </div>
                  </div>
                  <div className="text-left sm:text-right shrink-0">
                    <div className="text-sm font-bold text-slate-900">
                      {pos.settled
                        ? `Payout: ${pos.payout.toFixed(2)}`
                        : `${pos.currentValue.toFixed(2)}`}{" "}
                      ETB
                    </div>
                    <div
                      className={`text-xs font-bold ${
                        pos.unrealizedPnl >= 0 ? "text-emerald-600" : "text-rose-600"
                      }`}
                    >
                      {pos.unrealizedPnl >= 0 ? "+" : ""}
                      {pos.unrealizedPnl.toFixed(2)} ETB
                    </div>
                  </div>
                </div>
              </Link>
            ))
          )}
        </div>
      ) : tab === "trades" ? (
        <div className="skeuo-card rounded-2xl divide-y divide-slate-200/80 dark:divide-zinc-800">
          {data.trades.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">No trades recorded yet.</p>
          ) : (
            data.trades.map((t) => (
              <div key={t.id} className="flex items-center justify-between p-4 text-xs sm:text-sm">
                <div>
                  <div className="font-bold text-slate-900">{t.market_title}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {t.action} {t.shares_amount.toFixed(2)} {t.side} @{" "}
                    {t.price_per_share.toFixed(2)} ETB ·{" "}
                    {new Date(t.created_at).toLocaleString()}
                  </div>
                </div>
                <div className="font-mono font-bold text-slate-900 shrink-0 ml-3">
                  {t.points_amount.toFixed(1)} ETB
                </div>
              </div>
            ))
          )}
        </div>
      ) : tab === "deposits" ? (
        <div className="skeuo-card rounded-2xl divide-y divide-slate-200/80 dark:divide-zinc-800">
          {deposits.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="text-sm text-slate-500">No deposit requests yet.</p>
              <button
                onClick={() => setTopUpOpen(true)}
                className="skeuo-btn-primary rounded-lg px-4 py-2 text-xs font-bold"
              >
                Top Up via Telebirr / CBE
              </button>
            </div>
          ) : (
            deposits.map((dep) => (
              <div key={dep.id} className="flex items-center justify-between p-4 text-xs sm:text-sm">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900">
                      {dep.method} · {dep.amount_etb} ETB
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        dep.status === "APPROVED"
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                          : dep.status === "REJECTED"
                          ? "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                          : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                      }`}
                    >
                      {dep.status}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {dep.reference_text ? `Ref: ${dep.reference_text} · ` : ""}
                    {new Date(dep.created_at).toLocaleString()}
                  </div>
                </div>
                <div className="font-mono font-bold text-slate-900">
                  +{dep.points_amount} ETB
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="skeuo-card rounded-2xl divide-y divide-slate-200/80 dark:divide-zinc-800">
          {data.walletTransactions.map((tx) => (
            <div key={tx.id} className="flex items-center justify-between p-4 text-xs sm:text-sm">
              <div>
                <div className="font-semibold text-slate-900">{tx.note}</div>
                <div className="text-xs text-slate-500">
                  {tx.type} · {new Date(tx.created_at).toLocaleString()}
                </div>
              </div>
              <div className="text-right shrink-0 ml-3">
                <div
                  className={`font-mono font-bold ${
                    tx.amount >= 0 ? "text-emerald-600" : "text-slate-900"
                  }`}
                >
                  {tx.amount >= 0 ? "+" : ""}
                  {tx.amount.toFixed(2)} ETB
                </div>
                <div className="text-[11px] text-slate-500">
                  Bal: {tx.balance_after.toFixed(2)}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {topUpOpen && (
        <TopUpModal
          onClose={() => setTopUpOpen(false)}
          onSubmitted={async () => {
            await refreshUser();
            await loadPortfolio();
          }}
        />
      )}
    </div>
  );
}
