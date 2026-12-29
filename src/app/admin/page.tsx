"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";
import { MarketDTO } from "@/components/TradeModal";

const CATEGORIES = ["Economy", "Tech", "Sports", "Politics", "Culture", "Weather"];

export default function AdminPage() {
  const { user, loading: authLoading, openAuthModal } = useAuth();
  const [markets, setMarkets] = useState<MarketDTO[]>([]);
  const [statusTab, setStatusTab] = useState<"ALL" | "OPEN" | "CLOSED" | "RESOLVED">("ALL");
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

  const visibleMarkets = useMemo(() => {
    if (statusTab === "ALL") return markets;
    return markets.filter((m) => m.status === statusTab);
  }, [markets, statusTab]);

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
      setNotice(`Published: "${data.market.title}"`);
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
      `Resolved as ${outcome}. Settled ${s.settledPositions} position(s), paid out ${s.totalPayout.toFixed(2)} pts.`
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
      <div className="mx-auto max-w-md px-4 py-14 text-center">
        <div className="skeuo-card rounded-2xl p-6">
          <h1 className="text-lg font-bold text-slate-900">Admin Console</h1>
          <p className="mt-1.5 text-xs text-slate-600">
            Sign in with an admin account to manage markets and settle outcomes.
          </p>
          <button
            onClick={openAuthModal}
            className="skeuo-btn-primary mt-5 rounded-xl px-5 py-2 text-xs font-bold text-white"
          >
            Sign In
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-5 space-y-4">
      {/* Compact Header & KPI Strip */}
      <div className="skeuo-card rounded-2xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900">
            {user?.display_name ? `Welcome, ${user.display_name}` : "Admin Console"}
          </h1>
          <p className="text-xs text-slate-500">Create markets, toggle status, and settle outcomes</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="skeuo-well rounded-lg px-3 py-1.5 text-xs">
            <span className="text-slate-500 mr-1.5">Total</span>
            <strong className="text-slate-900">{stats.total}</strong>
          </div>
          <div className="skeuo-well rounded-lg px-3 py-1.5 text-xs">
            <span className="text-slate-500 mr-1.5">Open</span>
            <strong className="text-emerald-600">{stats.open}</strong>
          </div>
          <div className="skeuo-well rounded-lg px-3 py-1.5 text-xs">
            <span className="text-slate-500 mr-1.5">Resolved</span>
            <strong className="text-slate-900">{stats.resolved}</strong>
          </div>
          <div className="skeuo-well rounded-lg px-3 py-1.5 text-xs">
            <span className="text-slate-500 mr-1.5">Vol</span>
            <strong className="text-slate-900">
              {Math.round(stats.totalVol).toLocaleString()} pts
            </strong>
          </div>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-300">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 px-4 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Compact Create Market Panel */}
        <form
          onSubmit={handleCreateMarket}
          className="lg:col-span-4 skeuo-card rounded-2xl p-4 space-y-3"
        >
          <h2 className="text-sm font-bold text-slate-900">New Market</h2>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Question
            </label>
            <input
              type="text"
              placeholder="Will Ethiopia..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl skeuo-input px-3 py-1.5 text-xs font-medium outline-none"
              required
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Resolution rules
            </label>
            <textarea
              rows={2}
              placeholder="Resolves YES if..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl skeuo-input px-3 py-1.5 text-xs font-medium outline-none"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl skeuo-input px-2.5 py-1.5 text-xs font-semibold outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Start Yes ({initialYesPercent}%)
              </label>
              <input
                type="range"
                min={10}
                max={90}
                value={initialYesPercent}
                onChange={(e) => setInitialYesPercent(Number(e.target.value))}
                className="w-full mt-1.5 accent-blue-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Source
              </label>
              <input
                type="text"
                placeholder="e.g. NBE"
                value={resolutionSource}
                onChange={(e) => setResolutionSource(e.target.value)}
                className="w-full rounded-xl skeuo-input px-2.5 py-1.5 text-xs font-medium outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Closes at
              </label>
              <input
                type="datetime-local"
                value={closesAt}
                onChange={(e) => setClosesAt(e.target.value)}
                className="w-full rounded-xl skeuo-input px-2 py-1.5 text-[11px] font-medium outline-none"
                required
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={featured}
                onChange={(e) => setFeatured(e.target.checked)}
                className="rounded border-slate-300 accent-blue-600"
              />
              Featured
            </label>

            <button
              type="submit"
              disabled={creating}
              className="skeuo-btn-primary rounded-xl px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
            >
              {creating ? "Publishing..." : "Publish Market"}
            </button>
          </div>
        </form>

        {/* Right: Structured Markets Table */}
        <div className="lg:col-span-8 skeuo-card rounded-2xl overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-200/80 dark:border-zinc-800">
            <h2 className="text-sm font-bold text-slate-900">
              Markets ({visibleMarkets.length})
            </h2>
            <div className="inline-flex gap-1 rounded-lg skeuo-well p-0.5">
              {(["ALL", "OPEN", "CLOSED", "RESOLVED"] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setStatusTab(tab)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                    statusTab === tab
                      ? "bg-white text-slate-900 dark:bg-zinc-900 dark:text-white shadow-2xs"
                      : "text-slate-500 hover:text-slate-800 dark:text-zinc-400"
                  }`}
                >
                  {tab === "ALL" ? "All" : tab.charAt(0) + tab.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="p-8 text-center text-xs text-slate-500">Loading...</div>
          ) : visibleMarkets.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              No markets in this view.
            </div>
          ) : (
            <div className="divide-y divide-slate-200/70 dark:divide-zinc-800">
              {visibleMarkets.map((m) => (
                <div
                  key={m.id}
                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-200/30 dark:hover:bg-zinc-900/40 transition"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        {m.category}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          m.status === "OPEN"
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                            : m.status === "CLOSED"
                            ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                            : "bg-slate-200 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300"
                        }`}
                      >
                        {m.status}
                        {m.outcome ? ` · ${m.outcome}` : ""}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500">
                        {m.yesPercent}% Yes · {Math.round(m.volume_points)} pts · {m.traders_count} traders
                      </span>
                    </div>
                    <Link
                      href={`/markets/${m.id}`}
                      className="block truncate text-xs sm:text-sm font-bold text-slate-900 hover:text-blue-600"
                    >
                      {m.title}
                    </Link>
                  </div>

                  {m.status !== "RESOLVED" && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      {m.status === "OPEN" ? (
                        <button
                          onClick={() => handleToggleStatus(m.id, "CLOSED")}
                          className="skeuo-btn-neutral rounded-lg px-2 py-1 text-[11px] font-semibold"
                        >
                          Close
                        </button>
                      ) : (
                        <button
                          onClick={() => handleToggleStatus(m.id, "OPEN")}
                          className="skeuo-btn-neutral rounded-lg px-2 py-1 text-[11px] font-semibold"
                        >
                          Open
                        </button>
                      )}
                      <button
                        onClick={() => handleResolve(m.id, "YES")}
                        className="skeuo-btn-yes rounded-lg px-2.5 py-1 text-[11px] font-bold"
                      >
                        Yes
                      </button>
                      <button
                        onClick={() => handleResolve(m.id, "NO")}
                        className="skeuo-btn-no rounded-lg px-2.5 py-1 text-[11px] font-bold"
                      >
                        No
                      </button>
                      <button
                        onClick={() => handleResolve(m.id, "CANCELLED")}
                        className="skeuo-btn-neutral rounded-lg px-2 py-1 text-[11px] font-semibold"
                      >
                        Refund
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
