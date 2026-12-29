"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, Moon, Sun, TrendingUp, Trophy, Wallet } from "lucide-react";
import { useAuth } from "./AuthProvider";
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
      <header className="sticky top-0 z-40 border-b border-white/50 dark:border-white/10 bg-[#e4ebf5]/95 dark:bg-black/95 shadow-[0_6px_16px_rgba(163,177,198,0.4)] dark:shadow-[0_6px_20px_rgba(0,0,0,0.9)] backdrop-blur-md transition-colors">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-8">
            <Link href="/" className="flex items-center gap-2">
              <span className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
                DELPHI
              </span>
              <span className="rounded border border-slate-300/80 bg-slate-200/70 dark:border-zinc-800 dark:bg-zinc-900 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-zinc-400">
                ET
              </span>
            </Link>

            <nav className="hidden md:flex items-center gap-1 rounded-xl skeuo-well p-1">
              {navItems.map((item) => {
                const active =
                  item.href === "/"
                    ? pathname === "/" || pathname.startsWith("/markets")
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                      active
                        ? "bg-white text-slate-900 dark:bg-zinc-900 dark:text-white shadow-xs"
                        : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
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
              className="skeuo-btn-neutral rounded-xl p-2 text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            {loading ? (
              <div className="h-9 w-24 animate-pulse rounded-xl bg-slate-200 dark:bg-zinc-800" />
            ) : user ? (
              <>
                <Link
                  href="/portfolio"
                  className="skeuo-gold-pill rounded-xl px-3 py-1.5 text-xs sm:text-sm font-bold text-amber-900 dark:text-amber-300 hover:brightness-105 transition"
                >
                  {user.points_balance.toLocaleString(undefined, {
                    maximumFractionDigits: 0,
                  })}{" "}
                  pts
                </Link>
                <span className="hidden sm:inline-block rounded-xl skeuo-well px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-zinc-200">
                  {user.display_name}
                </span>
                <button
                  onClick={logout}
                  title="Sign out"
                  aria-label="Sign out"
                  className="skeuo-btn-neutral rounded-xl p-2 text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            ) : (
              <button
                onClick={openAuthModal}
                className="skeuo-btn-primary rounded-xl px-4 py-2 text-xs sm:text-sm font-bold text-white"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile bottom navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 flex md:hidden border-t border-slate-300 dark:border-zinc-800 bg-white/95 dark:bg-black/95 backdrop-blur-md">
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
                active ? "text-blue-600 dark:text-blue-400" : "text-slate-500 dark:text-zinc-400"
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
