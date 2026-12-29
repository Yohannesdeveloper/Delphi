import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  generateId,
  normalizeEthiopianPhone,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";
import { getDb } from "@/lib/db";

const WELCOME_BONUS_POINTS = 1000;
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

    const db = getDb();
    const now = new Date();
    const nowIso = now.toISOString();

    const otpRow = db
      .prepare(
        `
        SELECT id, code, attempts, expires_at
        FROM otp_codes
        WHERE phone = ? AND consumed = 0
        ORDER BY created_at DESC
        LIMIT 1
      `
      )
      .get(phone) as
      | { id: string; code: string; attempts: number; expires_at: string }
      | undefined;

    if (!otpRow) {
      return NextResponse.json(
        { error: "No active verification code. Request a new one." },
        { status: 401 }
      );
    }

    if (otpRow.expires_at <= nowIso) {
      db.prepare("UPDATE otp_codes SET consumed = 1 WHERE id = ?").run(otpRow.id);
      return NextResponse.json(
        { error: "Verification code expired. Request a new one." },
        { status: 401 }
      );
    }

    if (otpRow.attempts >= MAX_OTP_ATTEMPTS) {
      db.prepare("UPDATE otp_codes SET consumed = 1 WHERE id = ?").run(otpRow.id);
      return NextResponse.json(
        { error: "Too many incorrect attempts. Request a new verification code." },
        { status: 429 }
      );
    }

    if (otpRow.code !== hashOtp(code)) {
      const nextAttempts = otpRow.attempts + 1;
      db.prepare("UPDATE otp_codes SET attempts = ? WHERE id = ?").run(nextAttempts, otpRow.id);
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

    db.exec("BEGIN IMMEDIATE");
    let user: {
      id: string;
      phone: string;
      display_name: string;
      role: string;
      points_balance: number;
      created_at: string;
    };

    try {
      db.prepare("UPDATE otp_codes SET consumed = 1 WHERE id = ?").run(otpRow.id);

      const existing = db
        .prepare("SELECT id, phone, display_name, role, points_balance, created_at FROM users WHERE phone = ?")
        .get(phone) as typeof user | undefined;

      if (existing) {
        user = existing;
      } else {
        const userId = generateId("usr");
        const fallbackName = `Trader ${phone.slice(-4)}`;
        const displayName = displayNameInput.length >= 2 ? displayNameInput.slice(0, 32) : fallbackName;
        const userCount = db.prepare("SELECT COUNT(*) as count FROM users").get() as { count: number };
        const role = userCount.count === 0 ? "admin" : "user";

        db.prepare(
          `
          INSERT INTO users (id, phone, display_name, role, points_balance, created_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `
        ).run(userId, phone, displayName, role, WELCOME_BONUS_POINTS, nowIso);

        db.prepare(
          `
          INSERT INTO wallet_transactions (id, user_id, type, amount, balance_after, reference_id, note, created_at)
          VALUES (?, ?, 'WELCOME_BONUS', ?, ?, NULL, 'New account welcome bonus', ?)
        `
        ).run(generateId("wtx"), userId, WELCOME_BONUS_POINTS, WELCOME_BONUS_POINTS, nowIso);

        user = {
          id: userId,
          phone,
          display_name: displayName,
          role,
          points_balance: WELCOME_BONUS_POINTS,
          created_at: nowIso,
        };
      }

      const token = crypto.randomBytes(32).toString("hex");
      const sessionExpires = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();

      db.prepare(
        `
        INSERT INTO sessions (token, user_id, expires_at, created_at)
        VALUES (?, ?, ?, ?)
      `
      ).run(token, user.id, sessionExpires, nowIso);

      db.exec("COMMIT");

      const res = NextResponse.json({ ok: true, user });
      res.cookies.set(SESSION_COOKIE_NAME, token, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 7 * 24 * 60 * 60,
      });
      return res;
    } catch (txErr) {
      db.exec("ROLLBACK");
      throw txErr;
    }
  } catch (err) {
    console.error("verify-otp error:", err);
    return NextResponse.json({ error: "Failed to verify OTP" }, { status: 500 });
  }
}
