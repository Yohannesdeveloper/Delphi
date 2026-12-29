import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { generateId, generateOtpCode, normalizeEthiopianPhone } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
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

    const supabase = getSupabaseAdmin();
    const now = new Date();
    const nowIso = now.toISOString();

    const { data: existingUser } = await supabase
      .from("users")
      .select("id")
      .eq("phone", phone)
      .maybeSingle();

    // 1. Prefer free Telegram Bot OTP when configured
    if (isTelegramConfigured()) {
      const { data: link } = await supabase
        .from("telegram_links")
        .select("chat_id")
        .eq("phone", phone)
        .maybeSingle();

      if (!link) {
        const token = crypto.randomBytes(12).toString("hex");
        const expiresAt = new Date(now.getTime() + 10 * 60 * 1000).toISOString();

        await supabase
          .from("telegram_link_requests")
          .update({ consumed: 1 })
          .eq("phone", phone)
          .eq("consumed", 0);

        await supabase.from("telegram_link_requests").insert({
          token,
          phone,
          expires_at: expiresAt,
          consumed: 0,
          created_at: nowIso,
        });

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

      const { data: recent } = await supabase
        .from("otp_codes")
        .select("created_at")
        .eq("phone", phone)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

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

      await supabase
        .from("otp_codes")
        .update({ consumed: 1 })
        .eq("phone", phone)
        .eq("consumed", 0);

      await supabase.from("otp_codes").insert({
        id: generateId("otp"),
        phone,
        code: hashOtp(code),
        attempts: 0,
        expires_at: expiresAt,
        consumed: 0,
        created_at: nowIso,
      });

      return NextResponse.json({
        ok: true,
        channel: "telegram",
        phone,
        isNewUser: !existingUser,
        expiresInSeconds: 300,
      });
    }

    // 2. Fallback to SMS provider
    const { data: recent } = await supabase
      .from("otp_codes")
      .select("created_at")
      .eq("phone", phone)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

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

    await supabase
      .from("otp_codes")
      .update({ consumed: 1 })
      .eq("phone", phone)
      .eq("consumed", 0);

    await supabase.from("otp_codes").insert({
      id: generateId("otp"),
      phone,
      code: hashOtp(code),
      attempts: 0,
      expires_at: expiresAt,
      consumed: 0,
      created_at: nowIso,
    });

    return NextResponse.json({
      ok: true,
      channel: "sms",
      phone,
      isNewUser: !existingUser,
      expiresInSeconds: 300,
    });
  } catch (err) {
    console.error("request-otp error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to send OTP" },
      { status: 500 }
    );
  }
}
