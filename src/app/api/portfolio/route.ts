import { NextResponse } from "next/server";
import { getProbabilities, round2 } from "@/lib/amm";
import { getSessionUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = getSupabaseAdmin();

    const { data: rawPositions, error: posErr } = await supabase
      .from("positions")
      .select(
        "*, markets(title, category, status, outcome, yes_pool, no_pool, closes_at)"
      )
      .eq("user_id", user.id)
      .or("shares.gt.0,settled.eq.1")
      .order("settled", { ascending: true })
      .order("updated_at", { ascending: false });

    if (posErr) throw posErr;

    let openPositionsValue = 0;
    const positions = (rawPositions ?? []).map((p: Record<string, unknown>) => {
      const m = p.markets as {
        title: string;
        category: string;
        status: string;
        outcome: string | null;
        yes_pool: number;
        no_pool: number;
        closes_at: string;
      };
      const { yesProb, noProb } = getProbabilities({
        yesPool: m.yes_pool,
        noPool: m.no_pool,
      });
      const side = p.side as "YES" | "NO";
      const shares = Number(p.shares);
      const settled = Number(p.settled);
      const payout = Number(p.payout);
      const totalCost = Number(p.total_cost);

      const currentPrice = side === "YES" ? yesProb : noProb;
      const currentValue = settled ? payout : round2(shares * currentPrice);
      const unrealizedPnl = round2(currentValue - totalCost);
      if (!settled) {
        openPositionsValue = round2(openPositionsValue + currentValue);
      }
      return {
        id: p.id,
        market_id: p.market_id,
        side,
        shares,
        avg_cost: Number(p.avg_cost),
        total_cost: totalCost,
        settled,
        payout,
        updated_at: p.updated_at,
        market_title: m.title,
        market_category: m.category,
        market_status: m.status,
        market_outcome: m.outcome,
        yes_pool: m.yes_pool,
        no_pool: m.no_pool,
        closes_at: m.closes_at,
        currentPrice,
        currentValue,
        unrealizedPnl,
      };
    });

    const { data: rawTrades } = await supabase
      .from("trades")
      .select("*, markets(title)")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(40);

    const trades = (rawTrades ?? []).map((t: Record<string, unknown>) => {
      const m = t.markets as { title?: string } | null;
      return {
        ...t,
        market_title: m?.title ?? "",
      };
    });

    const { data: walletTransactions } = await supabase
      .from("wallet_transactions")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(40);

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
      walletTransactions: walletTransactions ?? [],
    });
  } catch (err) {
    console.error("GET /api/portfolio error:", err);
    return NextResponse.json({ error: "Failed to load portfolio" }, { status: 500 });
  }
}
