"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Activity } from "lucide-react";

interface TickerMarket {
  id: string;
  title: string;
  category: string;
  yesPercent: number;
  volume_points: number;
}

export function LiveTicker() {
  const [items, setItems] = useState<TickerMarket[]>([]);

  useEffect(() => {
    fetch("/api/markets?status=OPEN", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { markets: [] }))
      .then((d) => setItems((d.markets ?? []).slice(0, 8)))
      .catch(() => {});
  }, []);

  const fallbackItems = [
    { label: "DELPHI ETHIOPIA", badge: "LIVE", accent: "text-emerald-400" },
    { label: "FREE TELEGRAM OTP", badge: "VERIFIED", accent: "text-sky-400" },
    { label: "1,000 PTS WELCOME BONUS", badge: "ACTIVE", accent: "text-amber-400" },
    { label: "INSTANT AUTO-SETTLEMENT", badge: "CPMM AMM", accent: "text-blue-400" },
  ];

  return (
    <div className="border-b border-slate-800/80 bg-[#050507] text-slate-200 overflow-hidden select-none">
      <div className="mx-auto max-w-7xl flex items-center">
        <div className="shrink-0 z-10 flex items-center gap-1.5 bg-black border-r border-zinc-800 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-widest text-emerald-400">
          <Activity className="h-3 w-3 animate-pulse" />
          <span>{items.length > 0 ? "LIVE TAPE" : "EXCHANGE"}</span>
        </div>

        <div className="flex-1 overflow-hidden">
          <div className="animate-ticker py-1.5 text-xs">
            {[0, 1].map((dup) => (
              <div key={dup} className="flex items-center gap-6 px-4">
                {items.length > 0
                  ? items.map((m) => (
                      <Link
                        key={`${dup}-${m.id}`}
                        href={`/markets/${m.id}`}
                        className="inline-flex items-center gap-2 whitespace-nowrap hover:text-white transition"
                      >
                        <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-slate-300">
                          {m.category}
                        </span>
                        <span className="max-w-[220px] truncate font-medium text-slate-300">
                          {m.title}
                        </span>
                        <span className="font-mono font-extrabold text-emerald-400">
                          {m.yesPercent}% YES
                        </span>
                        <span className="text-slate-600">•</span>
                      </Link>
                    ))
                  : fallbackItems.map((f, i) => (
                      <span
                        key={`${dup}-${i}`}
                        className="inline-flex items-center gap-2 whitespace-nowrap"
                      >
                        <span className="font-bold tracking-wider text-slate-300">
                          {f.label}
                        </span>
                        <span className={`font-mono text-[10px] font-extrabold ${f.accent}`}>
                          [{f.badge}]
                        </span>
                        <span className="text-slate-600">•</span>
                      </span>
                    ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
