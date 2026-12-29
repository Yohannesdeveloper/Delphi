import { NextResponse } from "next/server";
import { getProbabilities, round2 } from "@/lib/amm";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const db = getDb();

    const rawPositions = db
      .prepare(
        `
        SELECT p.*, m.title as market_title, m.category as market_category,
               m.status as market_status, m.outcome as market_outcome,
               m.yes_pool, m.no_pool, m.closes_at
        FROM positions p
        JOIN markets m ON m.id = p.market_id
        WHERE p.user_id = ? AND (p.shares > 0 OR p.settled = 1)
        ORDER BY p.settled ASC, p.updated_at DESC
      `
      )
      .all(user.id) as Array<{
      id: string;
      market_id: string;
      side: "YES" | "NO";
      shares: number;
      avg_cost: number;
      total_cost: number;
      settled: number;
      payout: number;
      updated_at: string;
      market_title: string;
      market_category: string;
      market_status: string;
      market_outcome: string | null;
      yes_pool: number;
      no_pool: number;
      closes_at: string;
    }>;

    let openPositionsValue = 0;
    const positions = rawPositions.map((p) => {
      const { yesProb, noProb } = getProbabilities({
        yesPool: p.yes_pool,
        noPool: p.no_pool,
      });
      const currentPrice = p.side === "YES" ? yesProb : noProb;
      const currentValue = p.settled ? p.payout : round2(p.shares * currentPrice);
      const unrealizedPnl = round2(currentValue - p.total_cost);
      if (!p.settled) {
        openPositionsValue = round2(openPositionsValue + currentValue);
      }
      return {
        ...p,
        currentPrice,
        currentValue,
        unrealizedPnl,
      };
    });

    const trades = db
      .prepare(
        `
        SELECT t.*, m.title as market_title
        FROM trades t
        JOIN markets m ON m.id = t.market_id
        WHERE t.user_id = ?
        ORDER BY t.created_at DESC
        LIMIT 40
      `
      )
      .all(user.id);

    const walletTransactions = db
      .prepare(
        `
        SELECT * FROM wallet_transactions
        WHERE user_id = ?
        ORDER BY created_at DESC
        LIMIT 40
      `
      )
      .all(user.id);

    return NextResponse.json({
      user,
      summary: {
        pointsBalance: round2(user.points_balance),
        openPositionsValue,
        totalEquity: round2(user.points_balance + openPositionsValue),
        activeCount: positions.filter((p) => !p.settled && p.shares > 0).length,
      },
      positions,
      trades,
      walletTransactions,
    });
  } catch (err) {
    console.error("GET /api/portfolio error:", err);
    return NextResponse.json({ error: "Failed to load portfolio" }, { status: 500 });
  }
}
