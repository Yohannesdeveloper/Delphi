import { connection } from "next/server";
import { getDb } from "@/lib/db";
import { serializeMarket } from "@/app/api/markets/route";
import { MarketsClient, EnrichedMarketDTO } from "@/components/MarketsClient";

export default async function HomePage() {
  await connection();
  let markets: EnrichedMarketDTO[] = [];

  try {
    const db = getDb();
    const rows = db
      .prepare(
        `
        SELECT * FROM markets
        ORDER BY
          CASE status WHEN 'OPEN' THEN 0 WHEN 'CLOSED' THEN 1 ELSE 2 END,
          featured DESC,
          volume_points DESC,
          created_at DESC
      `
      )
      .all() as Parameters<typeof serializeMarket>[0][];

    const historyRows = db
      .prepare(
        `
        SELECT market_id, yes_prob
        FROM market_price_history
        ORDER BY created_at ASC
      `
      )
      .all() as Array<{ market_id: string; yes_prob: number }>;

    const sparkMap = new Map<string, number[]>();
    for (const h of historyRows) {
      const arr = sparkMap.get(h.market_id) ?? [];
      arr.push(h.yes_prob);
      sparkMap.set(h.market_id, arr);
    }

    markets = rows.map((r) => {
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
    console.error("HomePage DB load error:", err);
  }

  return <MarketsClient initialMarkets={markets} />;
}
