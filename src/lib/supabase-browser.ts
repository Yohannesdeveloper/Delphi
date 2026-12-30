import { useEffect, useRef } from "react";
import { createClient, SupabaseClient } from "@supabase/supabase-js";

let browserClient: SupabaseClient | null = null;

export function getSupabaseBrowser(): SupabaseClient | null {
  if (typeof window === "undefined") return null;
  if (browserClient) return browserClient;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !anonKey || url.includes("your_supabase")) {
    return null;
  }

  browserClient = createClient(url, anonKey, {
    realtime: {
      params: { eventsPerSecond: 10 },
    },
  });
  return browserClient;
}

export interface RealtimeTableSub {
  table: string;
  filter?: string;
}

/**
 * Subscribes to Supabase Realtime postgres_changes on the given tables,
 * plus lightweight fallback polling & window-focus refresh so data stays
 * live even if Realtime isn't enabled yet on a table.
 */
export function useRealtimeSync(
  channelName: string,
  tables: RealtimeTableSub[],
  onChange: () => void,
  enabled = true,
  fallbackIntervalMs = 6000
) {
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const tablesKey = JSON.stringify(tables);

  useEffect(() => {
    if (!enabled) return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    const trigger = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        onChangeRef.current();
      }, 120);
    };

    const supabase = getSupabaseBrowser();
    let channel: ReturnType<SupabaseClient["channel"]> | null = null;

    if (supabase) {
      channel = supabase.channel(`${channelName}_${Date.now()}`);
      for (const sub of tables) {
        channel.on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: sub.table,
            ...(sub.filter ? { filter: sub.filter } : {}),
          },
          trigger
        );
      }
      channel.subscribe();
    }

    const onFocus = () => {
      if (document.visibilityState === "visible") {
        onChangeRef.current();
      }
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);

    const pollId = setInterval(() => {
      if (document.visibilityState === "visible") {
        onChangeRef.current();
      }
    }, fallbackIntervalMs);

    return () => {
      if (timer) clearTimeout(timer);
      clearInterval(pollId);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
      if (supabase && channel) {
        supabase.removeChannel(channel);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelName, tablesKey, enabled, fallbackIntervalMs]);
}
