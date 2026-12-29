"use client";

import React, { useMemo, useState } from "react";

export interface PricePoint {
  yes_prob: number;
  created_at: string;
}

export function Sparkline({
  points,
  positive = true,
  className = "w-20 h-7",
}: {
  points: number[];
  positive?: boolean;
  className?: string;
}) {
  if (!points || points.length < 2) return null;

  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = Math.max(0.05, max - min);
  const width = 80;
  const height = 28;
  const pad = 2;

  const coords = points.map((p, i) => {
    const x = (i / (points.length - 1)) * (width - pad * 2) + pad;
    const y = height - pad - ((p - min) / span) * (height - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const stroke = positive ? "#10b981" : "#f43f5e";

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className={className} fill="none">
      <polyline
        points={coords.join(" ")}
        stroke={stroke}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ProbabilityChart({ history }: { history: PricePoint[] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const data = useMemo(() => {
    if (!history || history.length === 0) return [];
    if (history.length === 1) {
      return [history[0], { ...history[0], created_at: new Date().toISOString() }];
    }
    return history;
  }, [history]);

  if (data.length === 0) {
    return (
      <div className="h-44 flex items-center justify-center rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-400">
        No probability history yet
      </div>
    );
  }

  const width = 640;
  const height = 180;
  const padX = 8;
  const padY = 16;

  const coords = data.map((pt, i) => {
    const x = (i / (data.length - 1)) * (width - padX * 2) + padX;
    const y = height - padY - pt.yes_prob * (height - padY * 2);
    return { x, y, pt };
  });

  const linePath = coords
    .map((c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(" ");

  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${
    height - padY
  } L ${coords[0].x.toFixed(1)} ${height - padY} Z`;

  const first = data[0].yes_prob;
  const last = data[data.length - 1].yes_prob;
  const isUp = last >= first;
  const strokeColor = isUp ? "#059669" : "#e11d48";
  const active = hoverIdx !== null ? coords[hoverIdx] : coords[coords.length - 1];

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-700">YES Probability Trend</span>
          <span
            className={`rounded-full px-2 py-0.5 font-semibold ${
              isUp ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
            }`}
          >
            {isUp ? "+" : ""}
            {((last - first) * 100).toFixed(1)}%
          </span>
        </div>
        <div className="font-mono text-slate-600">
          <strong className="text-slate-900">{(active.pt.yes_prob * 100).toFixed(1)}%</strong>
          {" · "}
          {new Date(active.pt.created_at).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
          })}
        </div>
      </div>

      <div className="relative rounded-xl border border-slate-200 bg-slate-50/60 p-2">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-44 overflow-visible select-none"
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id="delphiProbGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0.24" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Horizontal reference lines (25%, 50%, 75%) */}
          {[0.25, 0.5, 0.75].map((lvl) => {
            const y = height - padY - lvl * (height - padY * 2);
            return (
              <g key={lvl}>
                <line
                  x1={padX}
                  x2={width - padX}
                  y1={y}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeDasharray="4 4"
                />
                <text
                  x={width - padX}
                  y={y - 4}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px]"
                >
                  {Math.round(lvl * 100)}%
                </text>
              </g>
            );
          })}

          <path d={areaPath} fill="url(#delphiProbGrad)" />
          <path
            d={linePath}
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Hover vertical line & dot */}
          {hoverIdx !== null && (
            <line
              x1={active.x}
              x2={active.x}
              y1={padY}
              y2={height - padY}
              stroke="#94a3b8"
              strokeDasharray="3 3"
            />
          )}
          <circle
            cx={active.x}
            cy={active.y}
            r="4.5"
            fill={strokeColor}
            stroke="#ffffff"
            strokeWidth="2"
          />

          {/* Invisible hover hit targets */}
          {coords.map((c, i) => (
            <rect
              key={i}
              x={c.x - width / data.length / 2}
              y={0}
              width={width / data.length}
              height={height}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(i)}
            />
          ))}
        </svg>
      </div>
    </div>
  );
}
