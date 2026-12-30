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
      <div className="sticky top-3 z-40 px-4 sm:px-6">
        <header className="mx-auto max-w-6xl rounded-2xl skeuo-card px-4 sm:px-5 h-16 flex items-center justify-between gap-4">
          {/* Left: Logo */}
          <div className="flex items-center gap-3 shrink-0">
            <Link href="/" className="flex items-center gap-2.5">
              <img
                src="/logo.png"
                alt="Delphi logo"
                className="h-9 w-9 rounded-xl object-cover border border-white/60 dark:border-white/10 shadow-xs"
              />
              <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                Delphi<span className="text-blue-600">.</span>
              </span>
            </Link>
          </div>

          {/* Center: Nav Links */}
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
                  className={`rounded-lg px-4 py-1.5 text-xs font-bold transition ${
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

          {/* Right: Theme + Balance + Actions */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={toggleTheme}
              title={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
              aria-label="Toggle color theme"
              className="skeuo-btn-neutral rounded-xl p-2 text-slate-600 dark:text-zinc-300"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            {loading ? (
              <div className="h-9 w-28 animate-pulse rounded-xl bg-slate-200/70 dark:bg-zinc-900" />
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
                  className="skeuo-btn-primary inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs sm:text-sm font-bold text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Top Up
                </button>

                <button
                  onClick={logout}
                  title="Sign out"
                  aria-label="Sign out"
                  className="skeuo-btn-neutral rounded-xl p-2 text-slate-600 dark:text-zinc-300"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            ) : (
              <button
                onClick={openAuthModal}
                className="skeuo-btn-primary rounded-xl px-4 py-2 text-xs sm:text-sm font-bold text-white"
              >
                Get started ↗
              </button>
            )}
          </div>
        </header>
      </div>

      {/* Mobile bottom navigation */}
      <nav className="fixed bottom-3 left-4 right-4 z-40 flex md:hidden rounded-2xl skeuo-card overflow-hidden">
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
