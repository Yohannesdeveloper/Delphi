"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Trash2 } from "lucide-react";
import { MARKET_CATEGORIES } from "@/lib/categories";
import { useRealtimeSync } from "@/lib/supabase-browser";
import { useAuth } from "@/components/AuthProvider";
import { NeumorphicSelect } from "@/components/NeumorphicSelect";
import { MarketDTO } from "@/components/TradeModal";

const CATEGORIES = MARKET_CATEGORIES;

interface AdminDeposit {
  id: string;
  user_id: string;
  user_name: string;
  user_phone: string;
  method: "TELEBIRR" | "CBE";
  amount_etb: number;
  points_amount: number;
  reference_text: string | null;
  screenshot_data: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  created_at: string;
}

export default function AdminPage() {
  const { user, loading: authLoading, openAuthModal } = useAuth();
  const [markets, setMarkets] = useState<MarketDTO[]>([]);
  const [deposits, setDeposits] = useState<AdminDeposit[]>([]);
  const [panelView, setPanelView] = useState<"markets" | "deposits">("markets");
  const [statusTab, setStatusTab] = useState<"ALL" | "OPEN" | "CLOSED" | "RESOLVED">("ALL");
  const [previewImg, setPreviewImg] = useState<string | null>(null);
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
  const [imageUrl, setImageUrl] = useState("");
  const [creating, setCreating] = useState(false);

  function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        setImageUrl(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  const loadData = useCallback(async () => {
    try {
      const [mRes, dRes] = await Promise.all([
        fetch("/api/markets?status=ALL", { cache: "no-store" }),
        user?.role === "admin"
          ? fetch("/api/deposits?scope=admin", { cache: "no-store" })
          : Promise.resolve(null),
      ]);
      if (mRes.ok) {
        const data = await mRes.json();
        setMarkets(data.markets ?? []);
      }
      if (dRes && dRes.ok) {
        const dJson = await dRes.json();
        setDeposits(dJson.deposits ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [user?.role]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useRealtimeSync(
    "admin_live",
    [{ table: "markets" }, { table: "deposits" }],
    loadData,
    user?.role === "admin",
    5000
  );

  const stats = useMemo(() => {
    const open = markets.filter((m) => m.status === "OPEN").length;
    const resolved = markets.filter((m) => m.status === "RESOLVED").length;
    const totalVol = markets.reduce((acc, m) => acc + m.volume_points, 0);
    const pendingDeposits = deposits.filter((d) => d.status === "PENDING").length;
    return { total: markets.length, open, resolved, totalVol, pendingDeposits };
  }, [markets, deposits]);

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
          imageUrl: imageUrl.trim() || undefined,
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
      setImageUrl("");
      setNotice(`Published: "${data.market.title}"`);
      await loadData();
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
      `Resolved as ${outcome}. Settled ${s.settledPositions} position(s), paid out ${s.totalPayout.toFixed(2)} ETB.`
    );
    await loadData();
  }

  async function handleToggleStatus(marketId: string, nextStatus: "OPEN" | "CLOSED") {
    setError(null);
    const res = await fetch(`/api/markets/${marketId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      await loadData();
    }
  }

  async function handleReviewDeposit(depositId: string, decision: "APPROVED" | "REJECTED") {
    setError(null);
    setNotice(null);
    const res = await fetch(`/api/deposits/${depositId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Could not review deposit");
      return;
    }
    setNotice(
      decision === "APPROVED"
        ? `Deposit approved. Credited ${data.result.pointsAmount} ETB to user wallet.`
        : "Deposit rejected."
    );
    await loadData();
  }

  async function handleDeleteMarket(marketId: string, marketTitle: string) {
    if (!window.confirm(`Delete market "${marketTitle}"? This cannot be undone.`)) {
      return;
    }
    setError(null);
    setNotice(null);
    const res = await fetch(`/api/markets/${marketId}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "Failed to delete market");
      return;
    }
    setNotice(`Deleted market: "${marketTitle}"`);
    await loadData();
  }

  async function handleDeleteDeposit(depositId: string) {
    if (!window.confirm("Delete this deposit record?")) {
      return;
    }
    setError(null);
    setNotice(null);
    const res = await fetch(`/api/deposits/${depositId}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "Failed to delete deposit");
      return;
    }
    setNotice("Deleted deposit record.");
    await loadData();
  }

  if (!authLoading && (!user || user.role !== "admin")) {
    return (
      <div className="mx-auto max-w-md px-4 py-14 text-center">
        <div className="skeuo-card rounded-2xl p-6">
          <h1 className="text-lg font-bold text-slate-900">Admin Console</h1>
          <p className="mt-1.5 text-xs text-slate-600">
            Sign in with an admin account to manage markets, approve deposits, and settle outcomes.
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
            {user?.display_name ? `Welcome, Admin ${user.display_name}` : "Admin Console"}
          </h1>
          <p className="text-xs text-slate-500">Manage markets, approve deposits, and settle outcomes</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="skeuo-well rounded-lg px-3 py-1.5 text-xs">
            <span className="text-slate-500 mr-1.5">Markets</span>
            <strong className="text-slate-900">{stats.total}</strong>
          </div>
          <div className="skeuo-well rounded-lg px-3 py-1.5 text-xs">
            <span className="text-slate-500 mr-1.5">Open</span>
            <strong className="text-emerald-600">{stats.open}</strong>
          </div>
          <div className="skeuo-well rounded-lg px-3 py-1.5 text-xs">
            <span className="text-slate-500 mr-1.5">Pending Deposits</span>
            <strong className="text-amber-600">{stats.pendingDeposits}</strong>
          </div>
          <div className="skeuo-well rounded-lg px-3 py-1.5 text-xs">
            <span className="text-slate-500 mr-1.5">Vol</span>
            <strong className="text-slate-900">
              {Math.round(stats.totalVol).toLocaleString()} ETB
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
            <textarea
              rows={3}
              placeholder="Will Ethiopia..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full min-h-[88px] rounded-xl skeuo-input px-3 py-2.5 text-sm font-medium outline-none resize-y"
              required
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Description
            </label>
            <textarea
              rows={2}
              placeholder="Describe the event and how it resolves..."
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
              <NeumorphicSelect
                value={category}
                onChange={setCategory}
                className="w-full"
                options={CATEGORIES.map((c) => ({ value: c, label: c }))}
              />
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

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Post Picture (optional)
            </label>
            <div className="flex items-center gap-2">
              {imageUrl && (
                <img
                  src={imageUrl}
                  alt="Post preview"
                  className="h-9 w-9 rounded-xl object-cover border border-white/60 dark:border-zinc-800 shrink-0"
                />
              )}
              <input
                type="text"
                placeholder="Paste image URL or upload →"
                value={imageUrl.startsWith("data:") ? "Uploaded image ready" : imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                className="w-full rounded-xl skeuo-input px-2.5 py-1.5 text-xs font-medium outline-none"
              />
              <label className="skeuo-btn-neutral shrink-0 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer">
                Upload
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>
              {imageUrl && (
                <button
                  type="button"
                  onClick={() => setImageUrl("")}
                  className="text-[11px] font-semibold text-slate-400 hover:text-rose-600"
                >
                  Clear
                </button>
              )}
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

        {/* Right: Markets & Deposits Management */}
        <div className="lg:col-span-8 skeuo-card rounded-2xl overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-200/80 dark:border-zinc-800">
            <div className="inline-flex gap-1 rounded-lg skeuo-well p-0.5">
              <button
                onClick={() => setPanelView("markets")}
                className={`rounded-md px-3 py-1 text-xs font-bold transition ${
                  panelView === "markets"
                    ? "bg-white text-slate-900 dark:bg-zinc-900 dark:text-white shadow-2xs"
                    : "text-slate-500 hover:text-slate-800 dark:text-zinc-400"
                }`}
              >
                Markets ({markets.length})
              </button>
              <button
                onClick={() => setPanelView("deposits")}
                className={`rounded-md px-3 py-1 text-xs font-bold transition ${
                  panelView === "deposits"
                    ? "bg-white text-slate-900 dark:bg-zinc-900 dark:text-white shadow-2xs"
                    : "text-slate-500 hover:text-slate-800 dark:text-zinc-400"
                }`}
              >
                Deposits ({stats.pendingDeposits} pending)
              </button>
            </div>

            {panelView === "markets" && (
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
            )}
          </div>

          {loading ? (
            <div className="p-8 text-center text-xs text-slate-500">Loading...</div>
          ) : panelView === "markets" ? (
            visibleMarkets.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                No markets in this view.
              </div>
            ) : (
              <div className="divide-y divide-slate-200/70 dark:divide-zinc-800">
                {visibleMarkets.map((m) => (
                  <div
                    key={m.id}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-zinc-900/40 transition"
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
                          {m.yesPercent}% Yes · {Math.round(m.volume_points)} ETB · {m.traders_count} traders
                        </span>
                      </div>
                      <Link
                        href={`/markets/${m.id}`}
                        className="block truncate text-xs sm:text-sm font-bold text-slate-900 hover:text-blue-600"
                      >
                        {m.title}
                      </Link>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {m.status !== "RESOLVED" && (
                        <>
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
                        </>
                      )}
                      <button
                        onClick={() => handleDeleteMarket(m.id, m.title)}
                        title="Delete market"
                        aria-label="Delete market"
                        className="rounded-lg border border-slate-200 dark:border-zinc-800 p-1.5 text-slate-400 hover:text-rose-600 hover:border-rose-300 dark:hover:border-rose-900 transition"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : deposits.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              No deposit requests yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-200/70 dark:divide-zinc-800">
              {deposits.map((dep) => (
                <div
                  key={dep.id}
                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => setPreviewImg(dep.screenshot_data)}
                      className="shrink-0 rounded-lg border border-slate-200 dark:border-zinc-800 overflow-hidden hover:opacity-80"
                    >
                      <img
                        src={dep.screenshot_data}
                        alt="Deposit proof"
                        className="h-12 w-12 object-cover"
                      />
                    </button>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-900">
                          {dep.user_name} ({dep.user_phone})
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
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
                        {dep.method} · <strong>{dep.amount_etb} ETB</strong>
                        {dep.reference_text ? ` · Ref: ${dep.reference_text}` : ""}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {dep.status === "PENDING" && (
                      <>
                        <button
                          onClick={() => handleReviewDeposit(dep.id, "APPROVED")}
                          className="skeuo-btn-yes rounded-lg px-3 py-1.5 text-xs font-bold"
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => handleReviewDeposit(dep.id, "REJECTED")}
                          className="skeuo-btn-no rounded-lg px-3 py-1.5 text-xs font-bold"
                        >
                          Reject
                        </button>
                      </>
                    )}
                    <button
                      onClick={() => handleDeleteDeposit(dep.id)}
                      title="Delete deposit"
                      aria-label="Delete deposit"
                      className="rounded-lg border border-slate-200 dark:border-zinc-800 p-1.5 text-slate-400 hover:text-rose-600 hover:border-rose-300 dark:hover:border-rose-900 transition"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Screenshot Zoom Modal */}
      {previewImg && (
        <div
          onClick={() => setPreviewImg(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 cursor-pointer"
        >
          <img
            src={previewImg}
            alt="Full payment screenshot"
            className="max-h-[85vh] max-w-full rounded-xl shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
