"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Coins,
  LogOut,
  Moon,
  Sun,
  TrendingUp,
  Trophy,
  Wallet,
} from "lucide-react";
import { useAuth } from "./AuthProvider";
import { MagneticButton } from "./MagneticButton";
import { useTheme } from "./ThemeProvider";

export function Navbar() {
  const pathname = usePathname();
  const { user, loading, openAuthModal, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const navItems = [
    { href: "/", label: "Markets", icon: TrendingUp },
    { href: "/leaderboard", label: "Leaderboard", icon: Trophy },
    { href: "/portfolio", label: "Portfolio", icon: Wallet },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-white/50 dark:border-white/10 bg-[#e4ebf5]/95 dark:bg-black/95 shadow-[0_6px_16px_rgba(163,177,198,0.45)] dark:shadow-[0_6px_20px_rgba(0,0,0,0.9)] backdrop-blur-md transition-colors">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link href="/" className="flex items-center gap-2.5 group">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-b from-blue-500 to-blue-700 text-white border border-blue-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_2px_6px_rgba(37,99,235,0.35)] group-hover:brightness-105 transition">
                <BarChart3 className="h-5 w-5" />
              </div>
              <div className="leading-tight flex items-center">
                <span className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
                  DELPHI
                </span>
                <span className="ml-2 rounded-md border border-slate-300/80 bg-slate-200/70 dark:border-zinc-800 dark:bg-zinc-900 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-zinc-400">
                  ET
                </span>
              </div>
            </Link>

            <nav className="hidden md:flex items-center gap-1 rounded-xl skeuo-well p-1">
              {navItems.map((item) => {
                const active =
                  item.href === "/"
                    ? pathname === "/" || pathname.startsWith("/markets")
                    : pathname.startsWith(item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      active
                        ? "bg-white text-slate-900 shadow-[0_1px_3px_rgba(15,23,42,0.12),inset_0_1px_0_#fff] border border-slate-200/80"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Icon className={`h-3.5 w-3.5 ${active ? "text-blue-600" : ""}`} />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={toggleTheme}
              title={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
              aria-label="Toggle color theme"
              className="skeuo-btn-neutral rounded-xl p-2 text-slate-600 dark:text-amber-300 hover:text-slate-900"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            {loading ? (
              <div className="h-9 w-28 animate-pulse rounded-xl bg-slate-200" />
            ) : user ? (
              <>
                <Link
                  href="/portfolio"
                  className="skeuo-gold-pill flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs sm:text-sm font-extrabold text-amber-950 hover:brightness-105 transition"
                >
                  <Coins className="h-4 w-4 text-amber-700" />
                  <span>
                    {user.points_balance.toLocaleString(undefined, {
                      maximumFractionDigits: 0,
                    })}{" "}
                    pts
                  </span>
                </Link>
                <div className="hidden sm:flex items-center gap-2 rounded-xl skeuo-well px-3 py-1.5 text-xs text-slate-700">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_6px_#10b981]" />
                  <span className="font-semibold text-slate-900">{user.display_name}</span>
                  {user.role === "admin" && (
                    <span className="rounded-md bg-gradient-to-b from-purple-500 to-purple-700 px-1.5 py-0.5 text-[10px] font-bold text-white shadow-2xs">
                      ADMIN
                    </span>
                  )}
                </div>
                <button
                  onClick={logout}
                  title="Sign out"
                  className="skeuo-btn-neutral rounded-xl p-2 text-slate-600 hover:text-slate-900"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            ) : (
              <MagneticButton
                onClick={openAuthModal}
                className="skeuo-btn-primary rounded-xl px-4 py-2 text-xs sm:text-sm font-bold text-white"
              >
                Sign In / Join
              </MagneticButton>
            )}
          </div>
        </div>
      </header>

      {/* Mobile bottom navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 flex md:hidden border-t border-slate-300 bg-gradient-to-t from-slate-100 to-white shadow-[0_-4px_12px_rgba(15,23,42,0.08)]">
        {navItems.map((item) => {
          const active =
            item.href === "/"
              ? pathname === "/" || pathname.startsWith("/markets")
              : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-1 flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-bold ${
                active ? "text-blue-600" : "text-slate-500"
              }`}
            >
              <Icon className="h-5 w-5" />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
