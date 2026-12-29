import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getDb } from "./db";

export const SESSION_COOKIE_NAME = "delphi_session";

export interface AuthUser {
  id: string;
  phone: string;
  display_name: string;
  role: "user" | "admin";
  points_balance: number;
  created_at: string;
}

/**
 * Normalizes Ethiopian phone numbers to E.164 format (+2519XXXXXXXX or +2517XXXXXXXX).
 * Accepts: +2519..., 2519..., 09..., 9..., +2517..., 07..., 7...
 */
export function normalizeEthiopianPhone(input: string): string | null {
  const cleaned = input.replace(/[\s\-()]/g, "");
  let local = "";

  if (cleaned.startsWith("+251")) {
    local = cleaned.slice(4);
  } else if (cleaned.startsWith("251")) {
    local = cleaned.slice(3);
  } else if (cleaned.startsWith("0")) {
    local = cleaned.slice(1);
  } else {
    local = cleaned;
  }

  if (!/^[79]\d{8}$/.test(local)) {
    return null;
  }

  return `+251${local}`;
}

export function generateOtpCode(): string {
  return String(crypto.randomInt(100000, 999999));
}

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString("hex")}`;
}

export async function getSessionUser(): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const db = getDb();
  const now = new Date().toISOString();

  const row = db
    .prepare(
      `
      SELECT u.id, u.phone, u.display_name, u.role, u.points_balance, u.created_at
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token = ? AND s.expires_at > ?
    `
    )
    .get(token, now) as AuthUser | undefined;

  return row ?? null;
}
