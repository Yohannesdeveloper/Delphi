import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { resolveMarketAndSettle, ResolutionOutcome } from "@/lib/settlement";
import { getSupabaseAdmin } from "@/lib/supabase";
import { MarketRow, serializeMarket } from "../route";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const supabase = getSupabaseAdmin();

    const { data: market } = await supabase
      .from("markets")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (!market) {
      return NextResponse.json({ error: "Market not found" }, { status: 404 });
    }

    const { data: rawTrades } = await supabase
      .from("trades")
      .select("id, side, action, points_amount, shares_amount, price_per_share, created_at, users(display_name)")
      .eq("market_id", id)
      .order("created_at", { ascending: false })
      .limit(25);

    const recentTrades = (rawTrades ?? []).map((t: Record<string, unknown>) => {
      const usr = t.users as { display_name?: string } | null;
      return {
        id: t.id,
        side: t.side,
        action: t.action,
        points_amount: t.points_amount,
        shares_amount: t.shares_amount,
        price_per_share: t.price_per_share,
        created_at: t.created_at,
        display_name: usr?.display_name ?? "Trader",
      };
    });

    const { data: priceHistory } = await supabase
      .from("market_price_history")
      .select("yes_prob, created_at")
      .eq("market_id", id)
      .order("created_at", { ascending: true })
      .limit(100);

    const user = await getSessionUser();
    let userPositions: unknown[] = [];
    if (user) {
      const { data: pos } = await supabase
        .from("positions")
        .select("id, side, shares, avg_cost, total_cost, settled, payout")
        .eq("user_id", user.id)
        .eq("market_id", id)
        .gt("shares", 0);
      userPositions = pos ?? [];
    }

    return NextResponse.json({
      market: serializeMarket(market as MarketRow),
      recentTrades,
      priceHistory: priceHistory ?? [],
      userPositions,
    });
  } catch (err) {
    console.error("GET /api/markets/[id] error:", err);
    return NextResponse.json({ error: "Failed to load market" }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user || user.role !== "admin") {
      return NextResponse.json({ error: "Admin access required" }, { status: 403 });
    }

    const { id } = await context.params;
    const body = await req.json();
    const supabase = getSupabaseAdmin();

    const { data: market } = await supabase
      .from("markets")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (!market) {
      return NextResponse.json({ error: "Market not found" }, { status: 404 });
    }

    if (body?.outcome) {
      const outcome = String(body.outcome).toUpperCase() as ResolutionOutcome;
      if (!["YES", "NO", "CANCELLED"].includes(outcome)) {
        return NextResponse.json({ error: "Invalid outcome" }, { status: 400 });
      }
      const summary = await resolveMarketAndSettle(id, outcome);
      const { data: updated } = await supabase
        .from("markets")
        .select("*")
        .eq("id", id)
        .single();
      return NextResponse.json({
        ok: true,
        market: serializeMarket(updated as MarketRow),
        settlement: summary,
      });
    }

    if (body?.status === "OPEN" || body?.status === "CLOSED") {
      if (market.status === "RESOLVED") {
        return NextResponse.json({ error: "Cannot reopen a resolved market" }, { status: 400 });
      }
      const { data: updated, error } = await supabase
        .from("markets")
        .update({ status: body.status })
        .eq("id", id)
        .select("*")
        .single();
      if (error || !updated) throw error;
      return NextResponse.json({ ok: true, market: serializeMarket(updated as MarketRow) });
    }

    return NextResponse.json({ error: "No valid update provided" }, { status: 400 });
  } catch (err) {
    console.error("PATCH /api/markets/[id] error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update market" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user || user.role !== "admin") {
      return NextResponse.json({ error: "Admin access required" }, { status: 403 });
    }

    const { id } = await context.params;
    const supabase = getSupabaseAdmin();

    const { error } = await supabase.from("markets").delete().eq("id", id);
    if (error) throw error;

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/markets/[id] error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete market" },
      { status: 500 }
    );
  }
}
