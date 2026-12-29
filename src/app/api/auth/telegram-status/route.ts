import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { generateId, generateOtpCode, normalizeEthiopianPhone } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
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

    const supabase = getSupabaseAdmin();
    const { data: link } = await supabase
      .from("telegram_links")
      .select("chat_id")
      .eq("phone", phone)
      .maybeSingle();

    if (!link) {
      return NextResponse.json({ linked: false });
    }

    const now = new Date();
    const nowIso = now.toISOString();

    const { data: recent } = await supabase
      .from("otp_codes")
      .select("created_at")
      .eq("phone", phone)
      .eq("consumed", 0)
      .gt("expires_at", nowIso)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    let otpSent = false;
    if (!recent) {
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
      otpSent = true;
    }

    const { data: existingUser } = await supabase
      .from("users")
      .select("id")
      .eq("phone", phone)
      .maybeSingle();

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
