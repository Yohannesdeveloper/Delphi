import { createClient, SupabaseClient } from "@supabase/supabase-js";

declare global {
  var __delphiSupabaseAdmin: SupabaseClient | undefined;
}

export function isSupabaseConfigured(): boolean {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return Boolean(url && key && !url.includes("your_supabase"));
}

export function getSupabaseAdmin(): SupabaseClient {
  if (!globalThis.__delphiSupabaseAdmin) {
    const url =
      process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
      process.env.SUPABASE_URL?.trim();
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

    if (!url || !serviceKey || url.includes("your_supabase")) {
      throw new Error(
        "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local."
      );
    }

    globalThis.__delphiSupabaseAdmin = createClient(url, serviceKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }

  return globalThis.__delphiSupabaseAdmin;
}
