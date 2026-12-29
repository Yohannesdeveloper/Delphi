"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Lock,
  MessageSquare,
  Phone,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { MagneticButton } from "./MagneticButton";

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
        setError(data.error || "Could not send OTP");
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
        setError(data.error || "Invalid OTP");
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
      <div className="w-full max-w-md rounded-2xl skeuo-card overflow-hidden animate-fade-up">
        {/* Anodized Dark Vault Header */}
        <div className="skeuo-dark-console px-6 py-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-b from-blue-400 to-blue-700 border border-blue-300/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_4px_10px_rgba(37,99,235,0.4)] flex items-center justify-center font-extrabold text-base">
              D
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold tracking-tight">
                  {step === "phone"
                    ? "Access DELPHI"
                    : step === "telegram"
                    ? "Link Telegram OTP"
                    : "Verify 6-Digit Code"}
                </h2>
                <span className="rounded bg-emerald-500/20 border border-emerald-400/30 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                  SECURE
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Ethiopia&apos;s Prediction Exchange
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Step Progress Strip */}
        <div className="bg-slate-100 border-b border-slate-200 px-6 py-2 flex items-center justify-between text-[11px] font-semibold text-slate-500">
          <span className={step === "phone" ? "text-blue-700 font-bold" : "text-emerald-600"}>
            1. Phone Number
          </span>
          <span className="text-slate-300">•</span>
          <span
            className={
              step === "telegram"
                ? "text-blue-700 font-bold"
                : step === "otp"
                ? "text-emerald-600"
                : ""
            }
          >
            2. Delivery
          </span>
          <span className="text-slate-300">•</span>
          <span className={step === "otp" ? "text-blue-700 font-bold" : ""}>
            3. Verify
          </span>
        </div>

        <div className="p-6">
          {error && (
            <div className="mb-4 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700 shadow-2xs">
              {error}
            </div>
          )}

          {step === "phone" ? (
            <form onSubmit={handleRequestOtp} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                  Ethiopian Phone Number
                </label>
                <div className="flex items-center rounded-xl skeuo-input overflow-hidden">
                  <span className="inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 self-stretch px-3.5 bg-gradient-to-b from-slate-100 to-slate-200/80 border-r border-slate-300 text-sm font-bold text-slate-700 leading-none shadow-[inset_0_1px_0_#fff]">
                    <span>🇪🇹</span>
                    <span>+251</span>
                  </span>
                  <input
                    type="tel"
                    placeholder="911 223 344"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full bg-transparent px-3.5 py-3 text-sm font-semibold text-slate-900 outline-none"
                    required
                    autoFocus
                  />
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  Works with Ethio Telecom (09...) and Safaricom (07...).
                </p>
              </div>

              <MagneticButton
                type="submit"
                disabled={submitting}
                className="skeuo-btn-primary w-full rounded-xl py-3 text-sm font-bold text-white disabled:opacity-50"
              >
                <Phone className="h-4 w-4" />
                {submitting ? "Sending Code..." : "Continue with Phone"}
              </MagneticButton>

              {/* Trust & Psychology Rewards Strip */}
              <div className="rounded-xl skeuo-well p-3 space-y-1.5 text-xs text-slate-700">
                <div className="flex items-center gap-2 font-semibold text-slate-800">
                  <Sparkles className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                  <span>New traders receive 1,000 pts welcome bonus</span>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-slate-500">
                  <Lock className="h-3 w-3 text-emerald-600 shrink-0" />
                  <span>Zero fees · Free instant Telegram OTP verification</span>
                </div>
              </div>
            </form>
          ) : step === "telegram" && telegramLink ? (
            <div className="space-y-4">
              <div className="rounded-xl skeuo-well p-4 text-xs text-slate-800 space-y-2">
                <div className="font-bold flex items-center gap-1.5 text-sm text-slate-900">
                  <Send className="h-4 w-4 text-sky-600" />
                  One-time Telegram Link ({normalizedPhone})
                </div>
                <p className="text-slate-600 leading-relaxed">
                  Tap below to open <strong>@{telegramLink.botUsername}</strong> in Telegram and press <strong>Start</strong>. Your 6-digit login code will arrive instantly for free.
                </p>
              </div>

              <a
                href={telegramLink.deepLink}
                target="_blank"
                rel="noopener noreferrer"
                className="skeuo-btn-primary w-full rounded-xl py-3 text-sm font-bold text-white flex items-center justify-center gap-2"
              >
                <ExternalLink className="h-4 w-4" />
                Open @{telegramLink.botUsername} in Telegram
              </a>

              <div className="flex items-center justify-center gap-2 text-xs font-medium text-slate-500">
                <span className="h-2 w-2 rounded-full bg-sky-500 animate-ping" />
                Waiting for you to tap Start in Telegram...
              </div>

              <button
                type="button"
                onClick={() => {
                  setStep("phone");
                  setError(null);
                }}
                className="w-full text-xs font-semibold text-slate-500 hover:text-slate-800 py-1"
              >
                ← Change phone number
              </button>
            </div>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="rounded-xl skeuo-well px-3.5 py-2.5 text-xs text-slate-700 flex items-center gap-2">
                <MessageSquare className="h-4 w-4 shrink-0 text-blue-600" />
                <span>
                  Enter the 6-digit {channel === "telegram" ? "Telegram" : "SMS"} code sent for{" "}
                  <strong className="text-slate-900">{normalizedPhone}</strong>.
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  6-Digit Verification Code
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="••••••"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                  className="w-full rounded-xl skeuo-input px-3.5 py-3 text-center font-mono text-2xl font-bold tracking-[0.35em] text-slate-900 outline-none"
                  required
                  autoFocus
                />
              </div>

              {isNewUser && (
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                    Trader Display Name (optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Dawit M."
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full rounded-xl skeuo-input px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none"
                  />
                </div>
              )}

              <MagneticButton
                type="submit"
                disabled={submitting || otp.length !== 6}
                className="skeuo-btn-yes w-full rounded-xl py-3 text-sm font-bold text-white disabled:opacity-50"
              >
                <ShieldCheck className="h-4 w-4" />
                {submitting ? "Verifying..." : "Verify & Enter Exchange"}
              </MagneticButton>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setStep("phone");
                    setError(null);
                  }}
                  className="text-xs font-medium text-slate-500 hover:text-slate-800"
                >
                  ← Change phone
                </button>
                <button
                  type="button"
                  disabled={cooldown > 0 || submitting}
                  onClick={() => handleRequestOtp(undefined, normalizedPhone)}
                  className="text-xs font-bold text-blue-600 hover:text-blue-700 disabled:text-slate-400 flex items-center gap-1"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend Code"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
