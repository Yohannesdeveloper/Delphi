import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { generateId, generateOtpCode, normalizeEthiopianPhone } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { sendSmsOtp } from "@/lib/sms";
import {
  getTelegramBotUsername,
  isTelegramConfigured,
  sendTelegramOtp,
} from "@/lib/telegram";

function hashOtp(code: string): string {
  return crypto.createHash("sha256").update(code).digest("hex");
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const rawPhone = String(body?.phone ?? "");
    const phone = normalizeEthiopianPhone(rawPhone);

    if (!phone) {
      return NextResponse.json(
        {
          error:
            "Enter a valid Ethiopian phone number (e.g. +251 911 223 344 or 0911223344).",
        },
        { status: 400 }
      );
    }

    const db = getDb();
    const now = new Date();
    const nowIso = now.toISOString();

    const existingUser = db
      .prepare("SELECT id FROM users WHERE phone = ?")
      .get(phone) as { id: string } | undefined;

    // 1. Prefer free Telegram Bot OTP when configured
    if (isTelegramConfigured()) {
      const link = db
        .prepare("SELECT chat_id FROM telegram_links WHERE phone = ?")
        .get(phone) as { chat_id: string } | undefined;

      if (!link) {
        const token = crypto.randomBytes(12).toString("hex");
        const expiresAt = new Date(now.getTime() + 10 * 60 * 1000).toISOString();
        db.prepare("UPDATE telegram_link_requests SET consumed = 1 WHERE phone = ? AND consumed = 0").run(phone);
        db.prepare(
          `
          INSERT INTO telegram_link_requests (token, phone, expires_at, consumed, created_at)
          VALUES (?, ?, ?, 0, ?)
        `
        ).run(token, phone, expiresAt, nowIso);

        const botUsername = getTelegramBotUsername()!;
        return NextResponse.json({
          ok: true,
          needsTelegramLink: true,
          phone,
          isNewUser: !existingUser,
          botUsername,
          deepLink: `https://t.me/${botUsername}?start=${token}`,
        });
      }

      // Rate limit: 1 OTP per 30s per phone
      const recent = db
        .prepare(
          "SELECT created_at FROM otp_codes WHERE phone = ? ORDER BY created_at DESC LIMIT 1"
        )
        .get(phone) as { created_at: string } | undefined;

      if (recent) {
        const elapsedSec = (now.getTime() - new Date(recent.created_at).getTime()) / 1000;
        if (elapsedSec < 30) {
          return NextResponse.json(
            {
              error: `Please wait ${Math.ceil(30 - elapsedSec)}s before requesting another code.`,
            },
            { status: 429 }
          );
        }
      }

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

      return NextResponse.json({
        ok: true,
        channel: "telegram",
        phone,
        isNewUser: !existingUser,
        expiresInSeconds: 300,
      });
    }

    // 2. Fallback to SMS provider (AfroMessage / Twilio)
    const recent = db
      .prepare(
        "SELECT created_at FROM otp_codes WHERE phone = ? ORDER BY created_at DESC LIMIT 1"
      )
      .get(phone) as { created_at: string } | undefined;

    if (recent) {
      const elapsedSec = (now.getTime() - new Date(recent.created_at).getTime()) / 1000;
      if (elapsedSec < 30) {
        return NextResponse.json(
          {
            error: `Please wait ${Math.ceil(30 - elapsedSec)}s before requesting another code.`,
          },
          { status: 429 }
        );
      }
    }

    const code = generateOtpCode();
    const expiresAt = new Date(now.getTime() + 5 * 60 * 1000).toISOString();

    try {
      await sendSmsOtp(phone, code);
    } catch (smsErr) {
      const msg = smsErr instanceof Error ? smsErr.message : "Failed to send OTP";
      if (msg.startsWith("SMS_NOT_CONFIGURED:")) {
        return NextResponse.json(
          {
            error:
              "OTP delivery not configured. Add TELEGRAM_BOT_TOKEN & TELEGRAM_BOT_USERNAME (free) or AFROMESSAGE_API_KEY in .env.local.",
          },
          { status: 503 }
        );
      }
      console.error("SMS delivery error:", smsErr);
      return NextResponse.json(
        { error: "Failed to deliver verification code. Please try again." },
        { status: 502 }
      );
    }

    db.prepare("UPDATE otp_codes SET consumed = 1 WHERE phone = ? AND consumed = 0").run(phone);
    db.prepare(
      `
      INSERT INTO otp_codes (id, phone, code, attempts, expires_at, consumed, created_at)
      VALUES (?, ?, ?, 0, ?, 0, ?)
    `
    ).run(generateId("otp"), phone, hashOtp(code), expiresAt, nowIso);

    return NextResponse.json({
      ok: true,
      channel: "sms",
      phone,
      isNewUser: !existingUser,
      expiresInSeconds: 300,
    });
  } catch (err) {
    console.error("request-otp error:", err);
    return NextResponse.json({ error: "Failed to send OTP" }, { status: 500 });
  }
}
