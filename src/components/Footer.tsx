import Link from "next/link";

export function Footer() {
  return (
    <footer className="mt-12 border-t border-white/60 dark:border-white/10 bg-[#dde5f1]/80 dark:bg-black/95 transition-colors">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-sm font-extrabold tracking-tight text-slate-900 dark:text-white">
              DELPHI
            </div>
            <p className="text-xs text-slate-600 dark:text-zinc-400">
              Prediction market for Ethiopia. Trade YES/NO positions using points.
            </p>
          </div>

          <div className="flex items-center gap-6 text-xs font-semibold text-slate-600 dark:text-zinc-400">
            <Link href="/" className="hover:text-slate-900 dark:hover:text-white transition">
              Markets
            </Link>
            <Link href="/leaderboard" className="hover:text-slate-900 dark:hover:text-white transition">
              Leaderboard
            </Link>
            <Link href="/portfolio" className="hover:text-slate-900 dark:hover:text-white transition">
              Portfolio
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
