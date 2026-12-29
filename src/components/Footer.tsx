import Link from "next/link";
import { BarChart3, ShieldCheck } from "lucide-react";

export function Footer() {
  return (
    <footer className="mt-12 border-t border-white/60 dark:border-white/10 bg-[#dde5f1]/80 dark:bg-black/95 transition-colors">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-b from-blue-500 to-blue-700 text-white shadow-xs">
                <BarChart3 className="h-4 w-4" />
              </div>
              <span className="text-sm font-extrabold tracking-tight text-slate-900 dark:text-white">
                DELPHI ETHIOPIA
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Operational
              </span>
            </div>
            <p className="text-xs text-slate-600 max-w-md">
              Points-based real-world prediction exchange for Ethiopia. Trade YES/NO probabilities with automated CPMM pricing and instant settlement.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs font-bold text-slate-600">
            <Link href="/" className="hover:text-slate-900 transition">
              Markets
            </Link>
            <Link href="/leaderboard" className="hover:text-slate-900 transition">
              Leaderboard
            </Link>
            <Link href="/portfolio" className="hover:text-slate-900 transition">
              Portfolio
            </Link>
            <span className="inline-flex items-center gap-1 text-emerald-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              Telegram OTP
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
