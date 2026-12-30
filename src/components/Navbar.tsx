"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, Moon, Plus, Sun, TrendingUp, Trophy, Wallet } from "lucide-react";
import { useAuth } from "./AuthProvider";
import { useTheme } from "./ThemeProvider";
import { TopUpModal } from "./TopUpModal";

export function Navbar() {
  const pathname = usePathname();
  const { user, loading, openAuthModal, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [topUpOpen, setTopUpOpen] = useState(false);

  const navItems = [
    { href: "/", label: "Markets", icon: TrendingUp },
    { href: "/leaderboard", label: "Leaderboard", icon: Trophy },
    { href: "/portfolio", label: "Portfolio", icon: Wallet },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-zinc-800 bg-white/95 dark:bg-black/95 backdrop-blur-md transition-colors">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 gap-4">
          <div className="flex items-center gap-6">
            <Link href="/" className="flex items-center gap-2 shrink-0">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white font-bold text-sm">
                D
              </div>
              <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                Delphi<span className="text-blue-600">.</span>
              </span>
            </Link>

            <div className="hidden md:block h-5 w-px bg-slate-200 dark:bg-zinc-800" />

            <nav className="hidden md:flex items-center gap-5">
              {navItems.map((item) => {
                const active =
                  item.href === "/"
                    ? pathname === "/" || pathname.startsWith("/markets")
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`text-sm font-medium transition ${
                      active
                        ? "text-slate-900 dark:text-white font-semibold"
                        : "text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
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
              className="rounded-lg border border-slate-200 dark:border-zinc-800 p-2 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-zinc-900 transition"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            {loading ? (
              <div className="h-9 w-28 animate-pulse rounded-lg bg-slate-100 dark:bg-zinc-900" />
            ) : user ? (
              <>
                <Link
                  href="/portfolio"
                  className="hidden sm:flex flex-col items-end leading-tight px-2"
                >
                  <span className="text-[10px] font-medium text-slate-500 dark:text-zinc-400">
                    Balance
                  </span>
                  <span className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                    {user.points_balance.toLocaleString(undefined, {
                      maximumFractionDigits: 2,
                    })}{" "}
                    ETB
                  </span>
                </Link>

                <button
                  onClick={() => setTopUpOpen(true)}
                  className="inline-flex items-center gap-1 rounded-lg bg-blue-600 hover:bg-blue-700 px-3 py-2 text-xs sm:text-sm font-semibold text-white transition"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Top Up
                </button>

                <button
                  onClick={logout}
                  title="Sign out"
                  aria-label="Sign out"
                  className="rounded-lg border border-slate-200 dark:border-zinc-800 p-2 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-zinc-900 transition"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            ) : (
              <button
                onClick={openAuthModal}
                className="rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-xs sm:text-sm font-semibold text-white transition"
              >
                Get started ↗
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile bottom navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 flex md:hidden border-t border-slate-200 dark:border-zinc-800 bg-white/95 dark:bg-black/95 backdrop-blur-md">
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
              className={`flex flex-1 flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-semibold ${
                active ? "text-blue-600 dark:text-blue-400" : "text-slate-500 dark:text-zinc-400"
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      {topUpOpen && <TopUpModal onClose={() => setTopUpOpen(false)} />}
    </>
  );
}
