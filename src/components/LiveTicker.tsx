"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";

interface TickerMarket {
  id: string;
  title: string;
  category: string;
  yesPercent: number;
}

export function LiveTicker() {
  const [items, setItems] = useState<TickerMarket[]>([]);

  useEffect(() => {
    fetch("/api/markets?status=OPEN", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { markets: [] }))
      .then((d) => setItems((d.markets ?? []).slice(0, 8)))
      .catch(() => {});
  }, []);

  if (items.length === 0) return null;

  return (
    <div className="border-b border-slate-800/80 bg-[#050507] text-slate-200 overflow-hidden select-none">
      <div className="mx-auto max-w-7xl flex items-center">
        <div className="shrink-0 z-10 bg-black border-r border-zinc-800 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-emerald-400">
          Live
        </div>

        <div className="flex-1 overflow-hidden">
          <div className="animate-ticker py-1.5 text-xs">
            {[0, 1].map((dup) => (
              <div key={dup} className="flex items-center gap-6 px-4">
                {items.map((m) => (
                  <Link
                    key={`${dup}-${m.id}`}
                    href={`/markets/${m.id}`}
                    className="inline-flex items-center gap-2 whitespace-nowrap hover:text-white transition"
                  >
                    <span className="text-[11px] font-semibold text-zinc-400">
                      {m.category}
                    </span>
                    <span className="max-w-[220px] truncate font-medium text-slate-200">
                      {m.title}
                    </span>
                    <span className="font-mono font-bold text-emerald-400">
                      {m.yesPercent}% Yes
                    </span>
                    <span className="text-zinc-700">·</span>
                  </Link>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
