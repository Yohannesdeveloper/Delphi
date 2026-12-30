import { NextRequest, NextResponse } from "next/server";
import { round2, round4 } from "@/lib/amm";
import { generateId, getSessionUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { MarketRow, serializeMarket } from "../../route";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Sign in with your phone number to trade." }, { status: 401 });
    }

    const { id: marketId } = await context.params;
    const body = await req.json();
    const action = String(body?.action ?? "BUY").toUpperCase();
    const side = String(body?.side ?? "").toUpperCase();
    const amount = Number(body?.amount ?? 0);

    if (action !== "BUY" && action !== "SELL") {
      return NextResponse.json({ error: "Action must be BUY or SELL." }, { status: 400 });
    }
    if (side !== "YES" && side !== "NO") {
      return NextResponse.json({ error: "Side must be YES or NO." }, { status: 400 });
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: "Amount must be greater than 0." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();

    if (action === "BUY") {
      const pointsAmount = round2(amount);
      if (pointsAmount < 50) {
        return NextResponse.json({ error: "Minimum trade is 50 ETB." }, { status: 400 });
      }
      const { data, error } = await supabase.rpc("delphi_execute_buy", {
        p_user_id: user.id,
        p_market_id: marketId,
        p_side: side,
        p_points_amount: pointsAmount,
        p_trade_id: generateId("trd"),
        p_pos_id: generateId("pos"),
        p_wtx_id: generateId("wtx"),
        p_mph_id: generateId("mph"),
      });

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }

      const { data: updatedMarket } = await supabase
        .from("markets")
        .select("*")
        .eq("id", marketId)
        .single();

      const result = data as { sharesAmount: number; avgPrice: number; newBalance: number };
      return NextResponse.json({
        ok: true,
        action: "BUY",
        side,
        pointsAmount,
        sharesAmount: result.sharesAmount,
        avgPrice: result.avgPrice,
        newBalance: result.newBalance,
        market: serializeMarket(updatedMarket as MarketRow),
      });
    } else {
      const sharesAmount = round4(amount);
      const { data, error } = await supabase.rpc("delphi_execute_sell", {
        p_user_id: user.id,
        p_market_id: marketId,
        p_side: side,
        p_shares_amount: sharesAmount,
        p_trade_id: generateId("trd"),
        p_wtx_id: generateId("wtx"),
        p_mph_id: generateId("mph"),
      });

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }

      const { data: updatedMarket } = await supabase
        .from("markets")
        .select("*")
        .eq("id", marketId)
        .single();

      const result = data as { pointsAmount: number; avgPrice: number; newBalance: number };
      return NextResponse.json({
        ok: true,
        action: "SELL",
        side,
        pointsAmount: result.pointsAmount,
        sharesAmount,
        avgPrice: result.avgPrice,
        newBalance: result.newBalance,
        market: serializeMarket(updatedMarket as MarketRow),
      });
    }
  } catch (err) {
    console.error("POST /api/markets/[id]/trade error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Trade failed" },
      { status: 500 }
    );
  }
}
