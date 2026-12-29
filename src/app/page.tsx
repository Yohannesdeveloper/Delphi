import { connection } from "next/server";
import { MarketRow, serializeMarket } from "@/app/api/markets/route";
import { MarketsClient, EnrichedMarketDTO } from "@/components/MarketsClient";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";

export default async function HomePage() {
  await connection();
  let markets: EnrichedMarketDTO[] = [];

  if (isSupabaseConfigured()) {
    try {
      const supabase = getSupabaseAdmin();
      const { data: rows } = await supabase
        .from("markets")
        .select("*")
        .order("featured", { ascending: false })
        .order("volume_points", { ascending: false })
        .order("created_at", { ascending: false });

      const { data: historyRows } = await supabase
        .from("market_price_history")
        .select("market_id, yes_prob")
        .order("created_at", { ascending: true });

      const sparkMap = new Map<string, number[]>();
      for (const h of historyRows ?? []) {
        const arr = sparkMap.get(h.market_id) ?? [];
        arr.push(Number(h.yes_prob));
        sparkMap.set(h.market_id, arr);
      }

      const statusOrder: Record<string, number> = { OPEN: 0, CLOSED: 1, RESOLVED: 2 };
      const sorted = ((rows ?? []) as MarketRow[]).sort(
        (a, b) => (statusOrder[a.status] ?? 9) - (statusOrder[b.status] ?? 9)
      );

      markets = sorted.map((r) => {
        const base = serializeMarket(r);
        const pts = (sparkMap.get(r.id) ?? []).slice(-14);
        const delta =
          pts.length >= 2 ? Math.round((pts[pts.length - 1] - pts[0]) * 1000) / 10 : 0;
        return {
          ...base,
          sparkline: pts,
          delta,
        };
      });
    } catch (err) {
      console.error("HomePage Supabase load error:", err);
    }
  }

  return <MarketsClient initialMarkets={markets} />;
}
