import { getDb } from "./db";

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
 * Polls Telegram getUpdates so /start <token> works locally without a public webhook.
 * Links matching telegram_link_requests to telegram_links.
 */
export async function syncTelegramUpdates(): Promise<void> {
  const { token } = getBotConfig();
  if (!token) return;

  const db = getDb();
  const offsetRow = db
    .prepare("SELECT value FROM app_state WHERE key = 'telegram_update_offset'")
    .get() as { value: string } | undefined;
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

    if (!chatId || !text.startsWith("/start ")) continue;
    const linkToken = text.slice(7).trim();
    if (!linkToken) continue;

    const reqRow = db
      .prepare(
        `
        SELECT token, phone, expires_at, consumed
        FROM telegram_link_requests
        WHERE token = ?
      `
      )
      .get(linkToken) as
      | { token: string; phone: string; expires_at: string; consumed: number }
      | undefined;

    if (!reqRow || reqRow.consumed === 1 || reqRow.expires_at <= nowIso) {
      continue;
    }

    db.prepare(
      `
      INSERT INTO telegram_links (phone, chat_id, username, created_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(phone) DO UPDATE SET chat_id = excluded.chat_id, username = excluded.username
    `
    ).run(reqRow.phone, chatId, username, nowIso);

    db.prepare("UPDATE telegram_link_requests SET consumed = 1 WHERE token = ?").run(
      linkToken
    );
  }

  if (maxUpdateId >= offset) {
    db.prepare(
      `
      INSERT INTO app_state (key, value) VALUES ('telegram_update_offset', ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `
    ).run(String(maxUpdateId + 1));
  }
}
