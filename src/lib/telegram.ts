import { getSupabaseAdmin } from "./supabase";

function getBotConfig() {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const username = process.env.TELEGRAM_BOT_USERNAME?.trim().replace(/^@/, "");
  return { token, username };
}

export function isTelegramConfigured(): boolean {
  const { token, username } = getBotConfig();
  return Boolean(token && username);
}

export function getTelegramBotUsername(): string | undefined {
  return getBotConfig().username;
}

export async function sendTelegramMessage(chatId: string, text: string): Promise<void> {
  const { token } = getBotConfig();
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN is not configured");

  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: "HTML",
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok) {
    throw new Error(data?.description || `Telegram sendMessage failed (${res.status})`);
  }
}

export async function sendTelegramOtp(chatId: string, code: string): Promise<void> {
  const msg =
    `🔐 <b>DELPHI Verification Code</b>\n\n` +
    `Your 6-digit login code is: <code>${code}</code>\n\n` +
    `Expires in 5 minutes. Never share this code with anyone.`;
  await sendTelegramMessage(chatId, msg);
}

/**
 * Polls Telegram getUpdates so /start <token> works without a public webhook.
 * Links matching telegram_link_requests to telegram_links in Supabase.
 */
export async function syncTelegramUpdates(): Promise<void> {
  const { token } = getBotConfig();
  if (!token) return;

  const supabase = getSupabaseAdmin();
  const { data: offsetRow } = await supabase
    .from("app_state")
    .select("value")
    .eq("key", "telegram_update_offset")
    .maybeSingle();

  const offset = offsetRow ? Number(offsetRow.value) : 0;

  const url = `https://api.telegram.org/bot${token}/getUpdates?timeout=0&limit=50${
    offset > 0 ? `&offset=${offset}` : ""
  }`;

  const res = await fetch(url, { cache: "no-store" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok || !Array.isArray(data.result)) {
    return;
  }

  let maxUpdateId = offset - 1;
  const nowIso = new Date().toISOString();

  for (const update of data.result) {
    if (typeof update.update_id === "number" && update.update_id > maxUpdateId) {
      maxUpdateId = update.update_id;
    }

    const msg = update.message;
    const text = typeof msg?.text === "string" ? msg.text.trim() : "";
    const chatId = msg?.chat?.id ? String(msg.chat.id) : null;
    const username = msg?.from?.username ? String(msg.from.username) : null;

    if (!chatId || !text.startsWith("/start")) continue;
    const linkToken = text.startsWith("/start ") ? text.slice(7).trim() : "";
    if (!linkToken) {
      await sendTelegramMessage(
        chatId,
        "👋 Welcome to <b>DELPHI</b>! Enter your Ethiopian phone number on the DELPHI website and click <b>Open @delphi_ethiopia_bot</b> to receive your 6-digit login code."
      ).catch(() => {});
      continue;
    }

    const { data: reqRow } = await supabase
      .from("telegram_link_requests")
      .select("token, phone, expires_at, consumed")
      .eq("token", linkToken)
      .maybeSingle();

    if (!reqRow || reqRow.consumed === 1 || reqRow.expires_at <= nowIso) {
      await sendTelegramMessage(
        chatId,
        "⚠️ This login link has expired. Please go back to DELPHI and request a new code."
      ).catch(() => {});
      continue;
    }

    await supabase.from("telegram_links").upsert(
      {
        phone: reqRow.phone,
        chat_id: chatId,
        username,
        created_at: nowIso,
      },
      { onConflict: "phone" }
    );

    await supabase
      .from("telegram_link_requests")
      .update({ consumed: 1 })
      .eq("token", linkToken);

    await sendTelegramMessage(
      chatId,
      `✅ Connected <b>${reqRow.phone}</b> to DELPHI. Sending your login code now...`
    ).catch(() => {});
  }

  if (maxUpdateId >= offset) {
    await supabase.from("app_state").upsert(
      {
        key: "telegram_update_offset",
        value: String(maxUpdateId + 1),
      },
      { onConflict: "key" }
    );
  }
}
