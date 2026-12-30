import https from "node:https";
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

/**
 * Forces IPv4 (`family: 4`) via node:https so Node fetch() never hangs on IPv6
 * (`UND_ERR_CONNECT_TIMEOUT`) when calling api.telegram.org.
 */
function telegramRequest<T = Record<string, unknown>>(
  path: string,
  payload?: Record<string, unknown>
): Promise<{ status: number; data: T }> {
  return new Promise((resolve, reject) => {
    const bodyStr = payload ? JSON.stringify(payload) : undefined;
    const req = https.request(
      `https://api.telegram.org${path}`,
      {
        method: payload ? "POST" : "GET",
        family: 4,
        timeout: 12000,
        headers: bodyStr
          ? {
              "Content-Type": "application/json",
              "Content-Length": Buffer.byteLength(bodyStr),
            }
          : undefined,
      },
      (res) => {
        let raw = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => {
          raw += chunk;
        });
        res.on("end", () => {
          try {
            const parsed = JSON.parse(raw) as T;
            resolve({ status: res.statusCode ?? 500, data: parsed });
          } catch {
            resolve({ status: res.statusCode ?? 500, data: {} as T });
          }
        });
      }
    );

    req.on("timeout", () => {
      req.destroy(new Error("Telegram API request timed out"));
    });
    req.on("error", reject);

    if (bodyStr) {
      req.write(bodyStr);
    }
    req.end();
  });
}

export async function sendTelegramMessage(chatId: string, text: string): Promise<void> {
  const { token } = getBotConfig();
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN is not configured");

  const { status, data } = await telegramRequest<{
    ok?: boolean;
    description?: string;
  }>(`/bot${token}/sendMessage`, {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
  });

  if (status < 200 || status >= 300 || !data?.ok) {
    throw new Error(data?.description || `Telegram sendMessage failed (${status})`);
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

  const path = `/bot${token}/getUpdates?timeout=0&limit=50${
    offset > 0 ? `&offset=${offset}` : ""
  }`;

  const { status, data } = await telegramRequest<{
    ok?: boolean;
    result?: Array<{
      update_id?: number;
      message?: {
        text?: string;
        chat?: { id?: number | string };
        from?: { username?: string };
      };
    }>;
  }>(path);

  if (status < 200 || status >= 300 || !data?.ok || !Array.isArray(data.result)) {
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
