"use client";

import React, { useId, useMemo, useState } from "react";

export interface PricePoint {
  yes_prob: number;
  created_at: string;
}

export function CircularGauge({ percent }: { percent: number }) {
  const clamped = Math.min(99, Math.max(1, Math.round(percent)));
  const r = 18;
  const circumference = 2 * Math.PI * r;
  const offset = circumference - (clamped / 100) * circumference;
  const stroke = clamped >= 50 ? "#16a34a" : "#f97316";

  return (
    <div className="relative h-12 w-12 shrink-0 flex items-center justify-center">
      <svg viewBox="0 0 44 44" className="h-12 w-12 -rotate-90">
        <circle
          cx="22"
          cy="22"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth="3.5"
          className="text-slate-200 dark:text-zinc-800"
        />
        <circle
          cx="22"
          cy="22"
          r={r}
          fill="none"
          stroke={stroke}
          strokeWidth="3.5"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-500 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="text-[11px] font-bold text-slate-900 dark:text-white tabular-nums">
          {clamped}%
        </span>
        <span className="text-[8px] font-medium text-slate-400">chance</span>
      </div>
    </div>
  );
}

function buildRealisticZigzag(targetProb: number, seedKey: string): number[] {
  let hash = 0;
  for (let i = 0; i < seedKey.length; i++) {
    hash = (hash * 31 + seedKey.charCodeAt(i)) | 0;
  }
  const pts: number[] = [];
  const count = 24;
  let current = Math.min(0.92, Math.max(0.08, targetProb + (((hash % 17) - 8) / 100)));

  for (let i = 0; i < count - 1; i++) {
    hash = (hash * 1664525 + 1013904223) | 0;
    const step = ((hash % 100) / 100 - 0.5) * 0.085;
    const pull = (targetProb - current) * (i / count) * 0.35;
    current = Math.min(0.97, Math.max(0.03, current + step + pull));
    pts.push(Math.round(current * 1000) / 1000);
  }
  pts.push(targetProb);
  return pts;
}

export function Sparkline({
  points,
  positive = true,
  seedKey = "delphi",
  className = "w-full h-12",
}: {
  points: number[];
  positive?: boolean;
  seedKey?: string;
  className?: string;
}) {
  const gradId = useId();
  const series = useMemo(() => {
    if (!points || points.length < 3) {
      const target = points?.[points.length - 1] ?? 0.5;
      return buildRealisticZigzag(target, seedKey);
    }
    return points;
  }, [points, seedKey]);

  const min = Math.min(...series);
  const max = Math.max(...series);
  const span = Math.max(0.04, max - min);
  const width = 260;
  const height = 52;
  const padX = 4;
  const padY = 6;

  const coords = series.map((p, i) => {
    const x = (i / (series.length - 1)) * (width - padX * 2) + padX;
    const y = height - padY - ((p - min) / span) * (height - padY * 2);
    return { x, y };
  });

  const linePath = coords
    .map((c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(" ");
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${
    height - padY
  } L ${coords[0].x.toFixed(1)} ${height - padY} Z`;

  const stroke = positive ? "#16a34a" : "#dc2626";
  const last = coords[coords.length - 1];

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className={className} preserveAspectRatio="none">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.18" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <path
        d={linePath}
        fill="none"
        stroke={stroke}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={last.x} cy={last.y} r="3" fill={stroke} />
    </svg>
  );
}

export function ProbabilityChart({ history }: { history: PricePoint[] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const gradId = useId();

  const data = useMemo(() => {
    if (!history || history.length === 0) return [];
    if (history.length === 1) {
      return [history[0], { ...history[0], created_at: new Date().toISOString() }];
    }
    return history;
  }, [history]);

  if (data.length === 0) {
    return (
      <div className="h-44 flex items-center justify-center rounded-xl skeuo-well text-xs text-slate-500">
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
  const strokeColor = isUp ? "#2563eb" : "#dc2626";
  const active = hoverIdx !== null ? coords[hoverIdx] : coords[coords.length - 1];

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-700 dark:text-zinc-300">
            Probability history
          </span>
          <span
            className={`font-semibold ${
              isUp ? "text-emerald-600" : "text-rose-600"
            }`}
          >
            {isUp ? "+" : ""}
            {((last - first) * 100).toFixed(1)}%
          </span>
        </div>
        <div className="font-mono text-slate-600 dark:text-zinc-400">
          <strong className="text-slate-900 dark:text-white">
            {(active.pt.yes_prob * 100).toFixed(1)}%
          </strong>
          {" · "}
          {new Date(active.pt.created_at).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
          })}
        </div>
      </div>

      <div className="relative rounded-xl skeuo-well p-2">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-44 overflow-visible select-none"
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0.18" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {[0.25, 0.5, 0.75].map((lvl) => {
            const y = height - padY - lvl * (height - padY * 2);
            return (
              <g key={lvl}>
                <line
                  x1={padX}
                  x2={width - padX}
                  y1={y}
                  y2={y}
                  stroke="currentColor"
                  className="text-slate-200 dark:text-zinc-800"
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

          <path d={areaPath} fill={`url(#${gradId})`} />
          <path
            d={linePath}
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.25"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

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
            r="4"
            fill={strokeColor}
            stroke="#ffffff"
            strokeWidth="2"
          />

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
