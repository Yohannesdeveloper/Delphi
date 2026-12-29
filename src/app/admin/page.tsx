"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  CheckCircle2,
  Lock,
  Plus,
  Shield,
  TrendingUp,
  Unlock,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { MarketDTO } from "@/components/TradeModal";

const CATEGORIES = ["Economy", "Tech", "Sports", "Politics", "Culture", "Weather"];

export default function AdminPage() {
  const { user, loading: authLoading, openAuthModal } = useAuth();
  const [markets, setMarkets] = useState<MarketDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("Economy");
  const [resolutionSource, setResolutionSource] = useState("");
  const [closesAt, setClosesAt] = useState("2027-06-30T20:59");
  const [initialYesPercent, setInitialYesPercent] = useState(50);
  const [featured, setFeatured] = useState(true);
  const [creating, setCreating] = useState(false);

  const loadMarkets = useCallback(async () => {
    try {
      const res = await fetch("/api/markets?status=ALL", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setMarkets(data.markets ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMarkets();
  }, [loadMarkets]);

  const stats = useMemo(() => {
    const open = markets.filter((m) => m.status === "OPEN").length;
    const resolved = markets.filter((m) => m.status === "RESOLVED").length;
    const totalVol = markets.reduce((acc, m) => acc + m.volume_points, 0);
    return { total: markets.length, open, resolved, totalVol };
  }, [markets]);

  async function handleCreateMarket(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setCreating(true);
    try {
      const res = await fetch("/api/markets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description,
          category,
          resolutionSource,
          closesAt: new Date(closesAt).toISOString(),
          initialYesPercent,
          featured,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to create market");
        return;
      }
      setTitle("");
      setDescription("");
      setResolutionSource("");
      setNotice(`Published market: "${data.market.title}"`);
      await loadMarkets();
    } catch {
      setError("Network error creating market");
    } finally {
      setCreating(false);
    }
  }

  async function handleResolve(marketId: string, outcome: "YES" | "NO" | "CANCELLED") {
    setError(null);
    setNotice(null);
    const res = await fetch(`/api/markets/${marketId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ outcome }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed to resolve market");
      return;
    }
    const s = data.settlement;
    setNotice(
      `Resolved as ${outcome}. Settled ${s.settledPositions} position(s), paid out ${s.totalPayout.toFixed(2)} pts automatically.`
    );
    await loadMarkets();
  }

  async function handleToggleStatus(marketId: string, nextStatus: "OPEN" | "CLOSED") {
    setError(null);
    const res = await fetch(`/api/markets/${marketId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      await loadMarkets();
    }
  }

  if (!authLoading && (!user || user.role !== "admin")) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="skeuo-card rounded-2xl p-8">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-b from-purple-500 to-purple-700 text-white shadow-lg">
            <Shield className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-extrabold text-slate-900">Admin Command Center</h1>
          <p className="mt-2 text-sm text-slate-600">
            Sign in with an admin account to create markets and trigger automatic settlement.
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
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Dark Command Header */}
      <div className="skeuo-dark-console rounded-2xl p-5 sm:p-6 text-white">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-purple-500/20 border border-purple-400/30 px-2.5 py-0.5 text-[11px] font-bold text-purple-300 mb-2">
              <Shield className="h-3 w-3" />
              MARKET OPERATIONS
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight">Admin Command Center</h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
              Publish prediction markets, control liquidity status, and execute instant automated payouts.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="skeuo-dark-well rounded-xl px-3.5 py-2.5">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Markets</div>
              <div className="text-lg font-extrabold text-white">{stats.total}</div>
            </div>
            <div className="skeuo-dark-well rounded-xl px-3.5 py-2.5">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Open</div>
              <div className="text-lg font-extrabold text-emerald-400">{stats.open}</div>
            </div>
            <div className="skeuo-dark-well rounded-xl px-3.5 py-2.5">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Resolved</div>
              <div className="text-lg font-extrabold text-blue-400">{stats.resolved}</div>
            </div>
            <div className="skeuo-dark-well rounded-xl px-3.5 py-2.5">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Volume</div>
              <div className="text-lg font-extrabold text-amber-400">
                {Math.round(stats.totalVol).toLocaleString()}
              </div>
            </div>
          </div>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-300 px-4 py-3 text-sm font-medium text-emerald-900 flex items-center gap-2 shadow-2xs">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-rose-50 border border-rose-300 px-4 py-3 text-sm font-medium text-rose-800 shadow-2xs">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Create Market Form */}
        <form
          onSubmit={handleCreateMarket}
          className="skeuo-card rounded-2xl p-5 space-y-4 h-fit"
        >
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Plus className="h-4 w-4 text-blue-600" />
            Create New Market
          </h2>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
              Question (YES/NO)
            </label>
            <input
              type="text"
              placeholder="Will Ethiopia..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl skeuo-input px-3 py-2 text-sm font-medium outline-none"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
              Resolution Rules
            </label>
            <textarea
              rows={3}
              placeholder="Resolves YES if..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl skeuo-input px-3 py-2 text-sm font-medium outline-none"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl skeuo-input px-3 py-2 text-sm font-semibold outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                Initial YES ({initialYesPercent}%)
              </label>
              <input
                type="range"
                min={10}
                max={90}
                value={initialYesPercent}
                onChange={(e) => setInitialYesPercent(Number(e.target.value))}
                className="w-full mt-2 accent-blue-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
              Resolution Source
            </label>
            <input
              type="text"
              placeholder="e.g. National Bank of Ethiopia"
              value={resolutionSource}
              onChange={(e) => setResolutionSource(e.target.value)}
              className="w-full rounded-xl skeuo-input px-3 py-2 text-sm font-medium outline-none"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
              Closing Date & Time
            </label>
            <input
              type="datetime-local"
              value={closesAt}
              onChange={(e) => setClosesAt(e.target.value)}
              className="w-full rounded-xl skeuo-input px-3 py-2 text-sm font-medium outline-none"
              required
            />
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={featured}
              onChange={(e) => setFeatured(e.target.checked)}
              className="rounded border-slate-300 accent-blue-600"
            />
            Feature in Live Market Spotlight
          </label>

          <button
            type="submit"
            disabled={creating}
            className="skeuo-btn-primary w-full rounded-xl py-2.5 text-sm font-bold text-white disabled:opacity-50"
          >
            {creating ? "Publishing..." : "Publish Market"}
          </button>
        </form>

        {/* Manage & Settle Markets */}
        <div className="lg:col-span-2 space-y-3">
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Activity className="h-4 w-4 text-emerald-600" />
            Manage &amp; Settle Markets ({markets.length})
          </h2>

          {loading ? (
            <div className="h-48 animate-pulse rounded-2xl skeuo-card" />
          ) : markets.length === 0 ? (
            <div className="skeuo-card rounded-2xl p-10 text-center text-sm text-slate-500">
              No markets yet. Use the form on the left to publish your first market.
            </div>
          ) : (
            markets.map((m) => (
              <div key={m.id} className="skeuo-card rounded-2xl p-4 flex flex-col gap-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                        {m.category}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          m.status === "OPEN"
                            ? "bg-emerald-100 text-emerald-800"
                            : m.status === "CLOSED"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {m.status}
                        {m.outcome ? ` · ${m.outcome}` : ""}
                      </span>
                    </div>
                    <Link
                      href={`/markets/${m.id}`}
                      className="text-sm font-bold text-slate-900 hover:text-blue-600"
                    >
                      {m.title}
                    </Link>
                    <div className="mt-1 text-xs font-medium text-slate-500 flex items-center gap-3">
                      <span>YES {m.yesPercent}%</span>
                      <span className="flex items-center gap-1">
                        <TrendingUp className="h-3 w-3" />
                        {Math.round(m.volume_points)} pts
                      </span>
                      <span>{m.traders_count} traders</span>
                    </div>
                  </div>
                </div>

                {m.status !== "RESOLVED" && (
                  <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-slate-200/80">
                    {m.status === "OPEN" ? (
                      <button
                        onClick={() => handleToggleStatus(m.id, "CLOSED")}
                        className="skeuo-btn-neutral inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-700"
                      >
                        <Lock className="h-3.5 w-3.5" />
                        Close Trading
                      </button>
                    ) : (
                      <button
                        onClick={() => handleToggleStatus(m.id, "OPEN")}
                        className="skeuo-btn-neutral inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-700"
                      >
                        <Unlock className="h-3.5 w-3.5" />
                        Reopen
                      </button>
                    )}

                    <div className="ml-auto flex flex-wrap gap-2">
                      <button
                        onClick={() => handleResolve(m.id, "YES")}
                        className="skeuo-btn-yes rounded-lg px-3 py-1.5 text-xs font-bold"
                      >
                        Resolve YES
                      </button>
                      <button
                        onClick={() => handleResolve(m.id, "NO")}
                        className="skeuo-btn-no rounded-lg px-3 py-1.5 text-xs font-bold"
                      >
                        Resolve NO
                      </button>
                      <button
                        onClick={() => handleResolve(m.id, "CANCELLED")}
                        className="skeuo-btn-neutral rounded-lg px-3 py-1.5 text-xs font-bold text-slate-800"
                      >
                        Cancel &amp; Refund
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
