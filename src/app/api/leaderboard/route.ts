import { NextResponse } from "next/server";
import { getProbabilities, round2 } from "@/lib/amm";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";

export async function GET() {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json({ leaderboard: [] });
    }

    const supabase = getSupabaseAdmin();

    const { data: users, error: usersErr } = await supabase
      .from("users")
      .select("id, display_name, points_balance, created_at")
      .eq("role", "user");

    if (usersErr) throw usersErr;

    const { data: allTrades } = await supabase.from("trades").select("user_id");
    const tradeCountByUser = new Map<string, number>();
    for (const t of allTrades ?? []) {
      tradeCountByUser.set(t.user_id, (tradeCountByUser.get(t.user_id) ?? 0) + 1);
    }

    const { data: openPositions } = await supabase
      .from("positions")
      .select("user_id, side, shares, markets(yes_pool, no_pool)")
      .eq("settled", 0)
      .gt("shares", 0);

    const posValueByUser = new Map<string, number>();
    for (const p of openPositions ?? []) {
      const m = p.markets as unknown as { yes_pool: number; no_pool: number } | null;
      if (!m) continue;
      const { yesProb, noProb } = getProbabilities({
        yesPool: m.yes_pool,
        noPool: m.no_pool,
      });
      const val = Number(p.shares) * (p.side === "YES" ? yesProb : noProb);
      posValueByUser.set(p.user_id, (posValueByUser.get(p.user_id) ?? 0) + val);
    }

    const leaderboard = (users ?? [])
      .map((u) => {
        const positionsValue = round2(posValueByUser.get(u.id) ?? 0);
        const totalEquity = round2(Number(u.points_balance) + positionsValue);
        const netProfit = round2(totalEquity - 1000);
        return {
          id: u.id,
          display_name: u.display_name,
          points_balance: round2(Number(u.points_balance)),
          positions_value: positionsValue,
          total_equity: totalEquity,
          net_profit: netProfit,
          trades_count: tradeCountByUser.get(u.id) ?? 0,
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
