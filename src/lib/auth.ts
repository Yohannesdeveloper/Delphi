import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getSupabaseAdmin, isSupabaseConfigured } from "./supabase";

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
  if (!isSupabaseConfigured()) return null;

  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const supabase = getSupabaseAdmin();
  const now = new Date().toISOString();

  const { data: session } = await supabase
    .from("sessions")
    .select("user_id, expires_at")
    .eq("token", token)
    .gt("expires_at", now)
    .maybeSingle();

  if (!session?.user_id) return null;

  const { data: user } = await supabase
    .from("users")
    .select("id, phone, display_name, role, points_balance, created_at")
    .eq("id", session.user_id)
    .maybeSingle();

  return (user as AuthUser | null) ?? null;
}
