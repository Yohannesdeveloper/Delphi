import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  generateId,
  normalizeEthiopianPhone,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";

const WELCOME_BONUS_POINTS = 0;
const MAX_OTP_ATTEMPTS = 5;

function hashOtp(code: string): string {
  return crypto.createHash("sha256").update(code).digest("hex");
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const phone = normalizeEthiopianPhone(String(body?.phone ?? ""));
    const code = String(body?.code ?? "").trim();
    const displayNameInput = String(body?.displayName ?? "").trim();

    if (!phone) {
      return NextResponse.json({ error: "Invalid Ethiopian phone number." }, { status: 400 });
    }
    if (!/^\d{6}$/.test(code)) {
      return NextResponse.json({ error: "Enter the 6-digit OTP code." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const now = new Date();
    const nowIso = now.toISOString();

    const { data: otpRow } = await supabase
      .from("otp_codes")
      .select("id, code, attempts, expires_at")
      .eq("phone", phone)
      .eq("consumed", 0)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!otpRow) {
      return NextResponse.json(
        { error: "No active verification code. Request a new one." },
        { status: 401 }
      );
    }

    if (otpRow.expires_at <= nowIso) {
      await supabase.from("otp_codes").update({ consumed: 1 }).eq("id", otpRow.id);
      return NextResponse.json(
        { error: "Verification code expired. Request a new one." },
        { status: 401 }
      );
    }

    if (otpRow.attempts >= MAX_OTP_ATTEMPTS) {
      await supabase.from("otp_codes").update({ consumed: 1 }).eq("id", otpRow.id);
      return NextResponse.json(
        { error: "Too many incorrect attempts. Request a new verification code." },
        { status: 429 }
      );
    }

    if (otpRow.code !== hashOtp(code)) {
      const nextAttempts = otpRow.attempts + 1;
      await supabase
        .from("otp_codes")
        .update({ attempts: nextAttempts })
        .eq("id", otpRow.id);
      const remaining = MAX_OTP_ATTEMPTS - nextAttempts;
      return NextResponse.json(
        {
          error:
            remaining > 0
              ? `Invalid code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`
              : "Too many incorrect attempts. Request a new verification code.",
        },
        { status: 401 }
      );
    }

    await supabase.from("otp_codes").update({ consumed: 1 }).eq("id", otpRow.id);

    const adminPhone =
      normalizeEthiopianPhone(process.env.ADMIN_PHONE || "0942927999") ??
      "+251942927999";
    const isAdminPhone = phone === adminPhone;

    const { data: existing } = await supabase
      .from("users")
      .select("id, phone, display_name, role, points_balance, created_at")
      .eq("phone", phone)
      .maybeSingle();

    let user = existing;

    if (user && isAdminPhone && user.role !== "admin") {
      const { data: promoted } = await supabase
        .from("users")
        .update({ role: "admin" })
        .eq("id", user.id)
        .select("id, phone, display_name, role, points_balance, created_at")
        .single();
      if (promoted) user = promoted;
    }

    if (!user) {
      const userId = generateId("usr");
      const fallbackName = `Trader ${phone.slice(-4)}`;
      const displayName =
        displayNameInput.length >= 2 ? displayNameInput.slice(0, 32) : fallbackName;
      const role = isAdminPhone ? "admin" : "user";

      const { data: insertedUser, error: userErr } = await supabase
        .from("users")
        .insert({
          id: userId,
          phone,
          display_name: displayName,
          role,
          points_balance: WELCOME_BONUS_POINTS,
          created_at: nowIso,
        })
        .select("id, phone, display_name, role, points_balance, created_at")
        .single();

      if (userErr || !insertedUser) {
        throw new Error(userErr?.message || "Failed to create user");
      }

      if (WELCOME_BONUS_POINTS > 0) {
        await supabase.from("wallet_transactions").insert({
          id: generateId("wtx"),
          user_id: userId,
          type: "WELCOME_BONUS",
          amount: WELCOME_BONUS_POINTS,
          balance_after: WELCOME_BONUS_POINTS,
          reference_id: null,
          note: "New account welcome bonus",
          created_at: nowIso,
        });
      }

      user = insertedUser;
    }

    const token = crypto.randomBytes(32).toString("hex");
    const sessionExpires = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();

    await supabase.from("sessions").insert({
      token,
      user_id: user.id,
      expires_at: sessionExpires,
      created_at: nowIso,
    });

    const res = NextResponse.json({ ok: true, user });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });
    return res;
  } catch (err) {
    console.error("verify-otp error:", err);
    return NextResponse.json({ error: "Failed to verify OTP" }, { status: 500 });
  }
}
