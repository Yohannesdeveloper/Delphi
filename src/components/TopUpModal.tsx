"use client";

import React, { useState } from "react";
import { Check, Copy, Upload, X } from "lucide-react";
import { useAuth } from "./AuthProvider";

const PAYMENT_OPTIONS = [
  {
    id: "TELEBIRR" as const,
    name: "Telebirr",
    accountName: "DELPHI Ethiopia",
    accountNumber: process.env.NEXT_PUBLIC_TELEBIRR_ACCOUNT || "0942 927 999",
    hint: "Send via Telebirr app and attach your receipt screenshot.",
  },
  {
    id: "CBE" as const,
    name: "Commercial Bank of Ethiopia (CBE)",
    accountName: "DELPHI Ethiopia",
    accountNumber: process.env.NEXT_PUBLIC_CBE_ACCOUNT || "1000 4589 22103",
    hint: "Transfer via CBE Birr or mobile banking and attach screenshot.",
  },
];

function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file"));
      img.onload = () => {
        const maxDim = 1000;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.78));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function TopUpModal({
  onClose,
  onSubmitted,
}: {
  onClose: () => void;
  onSubmitted?: () => void;
}) {
  const { user, openAuthModal } = useAuth();
  const [method, setMethod] = useState<"TELEBIRR" | "CBE">("TELEBIRR");
  const [amountStr, setAmountStr] = useState("500");
  const [referenceText, setReferenceText] = useState("");
  const [screenshotData, setScreenshotData] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const selected = PAYMENT_OPTIONS.find((o) => o.id === method)!;
  const amount = Number(amountStr) || 0;

  async function handleCopy(text: string, id: string) {
    try {
      await navigator.clipboard.writeText(text.replace(/\s+/g, ""));
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore
    }
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const compressed = await compressImageFile(file);
      setScreenshotData(compressed);
    } catch {
      setError("Could not process screenshot. Please choose a valid image.");
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      openAuthModal();
      return;
    }
    if (!screenshotData) {
      setError("Please attach your payment screenshot.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/deposits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          method,
          amountEtb: amount,
          referenceText,
          screenshotData,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not submit deposit");
        return;
      }
      setSuccess(true);
      onSubmitted?.();
    } catch {
      setError("Network error while submitting deposit.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-zinc-800">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Top Up ETB Balance
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Transfer via Telebirr or CBE · Manual verification
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {success ? (
          <div className="p-6 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
              <Check className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Deposit Proof Submitted
              </h3>
              <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400">
                Your {method} deposit of <strong>{amount} ETB</strong> is pending review. Once approved,{" "}
                <strong>{amount} ETB</strong> will be credited to your wallet.
              </p>
            </div>
            <button
              onClick={onClose}
              className="w-full rounded-xl bg-blue-600 hover:bg-blue-700 py-2.5 text-sm font-semibold text-white"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
            {/* Payment Method Selector */}
            <div className="grid grid-cols-2 gap-2">
              {PAYMENT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMethod(opt.id)}
                  className={`rounded-xl border px-3 py-2.5 text-left transition ${
                    method === opt.id
                      ? "border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200"
                      : "border-slate-200 dark:border-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-900 text-slate-700 dark:text-zinc-300"
                  }`}
                >
                  <div className="text-xs font-bold">{opt.id === "TELEBIRR" ? "Telebirr" : "CBE"}</div>
                  <div className="text-[11px] opacity-75 truncate">{opt.accountNumber}</div>
                </button>
              ))}
            </div>

            {/* Selected Account Details */}
            <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 p-3.5 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                  {selected.name}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                  {selected.accountName}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                  {selected.accountNumber}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(selected.accountNumber, selected.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-zinc-200"
                >
                  {copiedId === selected.id ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-600" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      Copy
                    </>
                  )}
                </button>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">{selected.hint}</p>
            </div>

            {/* Amount */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-semibold text-slate-700 dark:text-zinc-300">
                  Deposit Amount (ETB)
                </span>
                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                  Credited: {amount} ETB
                </span>
              </div>
              <input
                type="number"
                min={100}
                step="1"
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3.5 py-2 text-sm font-bold text-slate-900 dark:text-white outline-none focus:border-blue-600"
                required
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[250, 500, 1000, 2500, 5000].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setAmountStr(String(v))}
                    className="flex-1 min-w-[60px] rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 py-1 text-xs font-semibold text-slate-700 dark:text-zinc-300"
                  >
                    {v.toLocaleString()} ETB
                  </button>
                ))}
              </div>
            </div>

            {/* Reference (optional) */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                Transaction Reference / Sender Phone (optional)
              </label>
              <input
                type="text"
                placeholder="e.g. FT24019... or 0911..."
                value={referenceText}
                onChange={(e) => setReferenceText(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 text-xs text-slate-900 dark:text-white outline-none focus:border-blue-600"
              />
            </div>

            {/* Screenshot Upload */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                Payment Screenshot
              </label>
              <label className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-900 p-4 cursor-pointer hover:border-blue-500 transition">
                {screenshotData ? (
                  <img
                    src={screenshotData}
                    alt="Payment screenshot preview"
                    className="max-h-36 rounded-lg object-contain"
                  />
                ) : (
                  <>
                    <Upload className="h-5 w-5 text-slate-400" />
                    <span className="text-xs font-medium text-slate-600 dark:text-zinc-400">
                      Click to attach Telebirr / CBE screenshot
                    </span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>

            {error && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || amount < 100}
              className="w-full rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 py-2.5 text-sm font-bold text-white transition"
            >
              {!user
                ? "Sign in to Top Up"
                : submitting
                ? "Submitting..."
                : "Submit Deposit Proof"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
