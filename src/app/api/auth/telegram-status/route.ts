import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { generateId, generateOtpCode, normalizeEthiopianPhone } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { isTelegramConfigured, sendTelegramOtp, syncTelegramUpdates } from "@/lib/telegram";

function hashOtp(code: string): string {
  return crypto.createHash("sha256").update(code).digest("hex");
}

export async function GET(req: NextRequest) {
  try {
    if (!isTelegramConfigured()) {
      return NextResponse.json({ error: "Telegram bot is not configured" }, { status: 503 });
    }

    const { searchParams } = new URL(req.url);
    const phone = normalizeEthiopianPhone(searchParams.get("phone") ?? "");
    if (!phone) {
      return NextResponse.json({ error: "Invalid phone" }, { status: 400 });
    }

    await syncTelegramUpdates();

    const db = getDb();
    const link = db
      .prepare("SELECT chat_id FROM telegram_links WHERE phone = ?")
      .get(phone) as { chat_id: string } | undefined;

    if (!link) {
      return NextResponse.json({ linked: false });
    }

    const now = new Date();
    const nowIso = now.toISOString();

    const recent = db
      .prepare(
        `
        SELECT created_at FROM otp_codes
        WHERE phone = ? AND consumed = 0 AND expires_at > ?
        ORDER BY created_at DESC
        LIMIT 1
      `
      )
      .get(phone, nowIso) as { created_at: string } | undefined;

    let otpSent = false;
    if (!recent) {
      const code = generateOtpCode();
      const expiresAt = new Date(now.getTime() + 5 * 60 * 1000).toISOString();
      await sendTelegramOtp(link.chat_id, code);
      db.prepare("UPDATE otp_codes SET consumed = 1 WHERE phone = ? AND consumed = 0").run(phone);
      db.prepare(
        `
        INSERT INTO otp_codes (id, phone, code, attempts, expires_at, consumed, created_at)
        VALUES (?, ?, ?, 0, ?, 0, ?)
      `
      ).run(generateId("otp"), phone, hashOtp(code), expiresAt, nowIso);
      otpSent = true;
    }

    const existingUser = db
      .prepare("SELECT id FROM users WHERE phone = ?")
      .get(phone) as { id: string } | undefined;

    return NextResponse.json({
      linked: true,
      otpSent,
      isNewUser: !existingUser,
    });
  } catch (err) {
    console.error("telegram-status error:", err);
    return NextResponse.json({ error: "Failed to check Telegram status" }, { status: 500 });
  }
}
