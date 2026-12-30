"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { X } from "lucide-react";
import { useRealtimeSync } from "@/lib/supabase-browser";

export interface User {
  id: string;
  phone: string;
  display_name: string;
  role: "user" | "admin";
  points_balance: number;
  created_at: string;
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  refreshUser: () => Promise<void>;
  openAuthModal: () => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  refreshUser: async () => {},
  openAuthModal: () => {},
  logout: async () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user ?? null);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  useRealtimeSync(
    "user_wallet_live",
    user ? [{ table: "users", filter: `id=eq.${user.id}` }] : [],
    refreshUser,
    Boolean(user),
    8000
  );

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        refreshUser,
        openAuthModal: () => setModalOpen(true),
        logout,
      }}
    >
      {children}
      {modalOpen && (
        <AuthModal
          onClose={() => setModalOpen(false)}
          onSuccess={async () => {
            await refreshUser();
            setModalOpen(false);
          }}
        />
      )}
    </AuthContext.Provider>
  );
}

function AuthModal({
  onClose,
  onSuccess,
}: {
  onClose: () => void;
  onSuccess: () => Promise<void>;
}) {
  const [step, setStep] = useState<"phone" | "telegram" | "otp">("phone");
  const [phone, setPhone] = useState("");
  const [normalizedPhone, setNormalizedPhone] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [isNewUser, setIsNewUser] = useState(false);
  const [channel, setChannel] = useState<"telegram" | "sms">("telegram");
  const [telegramLink, setTelegramLink] = useState<{
    botUsername: string;
    deepLink: string;
  } | null>(null);
  const [otp, setOtp] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  useEffect(() => {
    if (step !== "telegram" || !normalizedPhone) return;
    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetch(
          `/api/auth/telegram-status?phone=${encodeURIComponent(normalizedPhone)}`,
          { cache: "no-store" }
        );
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && data.linked) {
          setIsNewUser(Boolean(data.isNewUser));
          setChannel("telegram");
          setCooldown(30);
          setStep("otp");
        }
      } catch {
        // ignore transient poll errors
      }
    };

    const id = setInterval(poll, 2000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [step, normalizedPhone]);

  async function handleRequestOtp(e?: React.FormEvent, overridePhone?: string) {
    if (e) e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const targetPhone = overridePhone ?? phone;
      const res = await fetch("/api/auth/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: targetPhone }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not send code");
        return;
      }
      setNormalizedPhone(data.phone);
      setIsNewUser(Boolean(data.isNewUser));

      if (data.needsTelegramLink) {
        setTelegramLink({
          botUsername: data.botUsername,
          deepLink: data.deepLink,
        });
        setStep("telegram");
        return;
      }

      setChannel(data.channel === "sms" ? "sms" : "telegram");
      setOtp("");
      setCooldown(30);
      setStep("otp");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: normalizedPhone,
          code: otp,
          displayName: displayName.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid code");
        return;
      }
      await onSuccess();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl skeuo-card overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200/80 dark:border-zinc-800">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {step === "phone"
                ? "Sign in to DELPHI"
                : step === "telegram"
                ? "Connect Telegram"
                : "Enter verification code"}
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              {step === "phone"
                ? "Use your Ethiopian phone number"
                : step === "telegram"
                ? `Link ${normalizedPhone} to receive your code`
                : `Sent to ${normalizedPhone}`}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white transition"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6">
          {error && (
            <div className="mb-4 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {step === "phone" ? (
            <form onSubmit={handleRequestOtp} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-2">
                  Phone number
                </label>
                <div className="flex items-center rounded-xl skeuo-input overflow-hidden">
                  <span className="inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 self-stretch px-3.5 bg-slate-200/60 dark:bg-zinc-900 border-r border-slate-300 dark:border-zinc-800 text-sm font-semibold text-slate-700 dark:text-zinc-200 leading-none">
                    <span>🇪🇹</span>
                    <span>+251</span>
                  </span>
                  <input
                    type="tel"
                    placeholder="911 223 344"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full bg-transparent px-3.5 py-3 text-sm font-medium text-slate-900 dark:text-white outline-none"
                    required
                    autoFocus
                  />
                </div>
                <p className="mt-2 text-xs text-slate-500 dark:text-zinc-400">
                  Top up via Telebirr or CBE after signing in to start trading.
                </p>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="skeuo-btn-primary w-full rounded-xl py-2.5 text-sm font-bold text-white disabled:opacity-50"
              >
                {submitting ? "Sending..." : "Continue"}
              </button>
            </form>
          ) : step === "telegram" && telegramLink ? (
            <div className="space-y-4">
              <div className="rounded-xl skeuo-well p-4 text-xs text-slate-700 dark:text-zinc-300 leading-relaxed">
                Open <strong>@{telegramLink.botUsername}</strong> in Telegram and tap{" "}
                <strong>Start</strong>. Your 6-digit login code will be sent there right away.
              </div>

              <a
                href={telegramLink.deepLink}
                target="_blank"
                rel="noopener noreferrer"
                className="skeuo-btn-primary block w-full text-center rounded-xl py-2.5 text-sm font-bold text-white"
              >
                Open @{telegramLink.botUsername}
              </a>

              <p className="text-center text-xs text-slate-500 dark:text-zinc-400">
                Waiting for Telegram confirmation...
              </p>

              <button
                type="button"
                onClick={async () => {
                  const res = await fetch(
                    `/api/auth/telegram-status?phone=${encodeURIComponent(normalizedPhone)}`,
                    { cache: "no-store" }
                  );
                  if (res.ok) {
                    const data = await res.json();
                    if (data.linked) {
                      setIsNewUser(Boolean(data.isNewUser));
                      setChannel("telegram");
                      setCooldown(30);
                      setStep("otp");
                    } else {
                      setError("Not linked yet. Make sure you tapped Start in Telegram.");
                    }
                  }
                }}
                className="skeuo-btn-neutral w-full rounded-xl py-2 text-xs font-semibold"
              >
                I&apos;ve tapped Start — Check now
              </button>

              <button
                type="button"
                onClick={() => {
                  setStep("phone");
                  setError(null);
                }}
                className="w-full text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-zinc-200 py-1"
              >
                Change phone number
              </button>
            </div>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <p className="text-xs text-slate-600 dark:text-zinc-400">
                Enter the 6-digit code sent via {channel === "telegram" ? "Telegram" : "SMS"}.
              </p>

              <div>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="000000"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                  className="w-full rounded-xl skeuo-input px-3.5 py-3 text-center font-mono text-2xl font-bold tracking-[0.35em] text-slate-900 dark:text-white outline-none"
                  required
                  autoFocus
                />
              </div>

              {isNewUser && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                    Display name (optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Dawit M."
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full rounded-xl skeuo-input px-3.5 py-2.5 text-sm font-medium text-slate-900 dark:text-white outline-none"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || otp.length !== 6}
                className="skeuo-btn-yes w-full rounded-xl py-2.5 text-sm font-bold text-white disabled:opacity-50"
              >
                {submitting ? "Verifying..." : "Verify & Sign In"}
              </button>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setStep("phone");
                    setError(null);
                  }}
                  className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-zinc-200"
                >
                  Change phone
                </button>
                <button
                  type="button"
                  disabled={cooldown > 0 || submitting}
                  onClick={() => handleRequestOtp(undefined, normalizedPhone)}
                  className="text-xs font-semibold text-blue-600 dark:text-blue-400 disabled:text-slate-400"
                >
                  {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
