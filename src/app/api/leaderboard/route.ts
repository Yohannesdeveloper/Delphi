import { NextResponse } from "next/server";
import { getProbabilities, round2 } from "@/lib/amm";
import { getDb } from "@/lib/db";

export async function GET() {
  try {
    const db = getDb();

    const users = db
      .prepare(
        `
        SELECT u.id, u.display_name, u.points_balance, u.created_at,
               (SELECT COUNT(*) FROM trades t WHERE t.user_id = u.id) as trades_count
        FROM users u
        WHERE u.role = 'user'
      `
      )
      .all() as Array<{
      id: string;
      display_name: string;
      points_balance: number;
      created_at: string;
      trades_count: number;
    }>;

    const openPositions = db
      .prepare(
        `
        SELECT p.user_id, p.side, p.shares, m.yes_pool, m.no_pool
        FROM positions p
        JOIN markets m ON m.id = p.market_id
        WHERE p.settled = 0 AND p.shares > 0
      `
      )
      .all() as Array<{
      user_id: string;
      side: "YES" | "NO";
      shares: number;
      yes_pool: number;
      no_pool: number;
    }>;

    const posValueByUser = new Map<string, number>();
    for (const p of openPositions) {
      const { yesProb, noProb } = getProbabilities({
        yesPool: p.yes_pool,
        noPool: p.no_pool,
      });
      const val = p.shares * (p.side === "YES" ? yesProb : noProb);
      posValueByUser.set(p.user_id, (posValueByUser.get(p.user_id) ?? 0) + val);
    }

    const leaderboard = users
      .map((u) => {
        const positionsValue = round2(posValueByUser.get(u.id) ?? 0);
        const totalEquity = round2(u.points_balance + positionsValue);
        const netProfit = round2(totalEquity - 1000);
        return {
          id: u.id,
          display_name: u.display_name,
          points_balance: round2(u.points_balance),
          positions_value: positionsValue,
          total_equity: totalEquity,
          net_profit: netProfit,
          trades_count: u.trades_count,
        };
      })
      .sort((a, b) => b.total_equity - a.total_equity)
      .slice(0, 25);

    return NextResponse.json({ leaderboard });
  } catch (err) {
    console.error("GET /api/leaderboard error:", err);
    return NextResponse.json({ error: "Failed to load leaderboard" }, { status: 500 });
  }
}
