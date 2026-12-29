import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { resolveMarketAndSettle, ResolutionOutcome } from "@/lib/settlement";
import { serializeMarket } from "../route";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const db = getDb();
    const market = db.prepare("SELECT * FROM markets WHERE id = ?").get(id) as
      | Parameters<typeof serializeMarket>[0]
      | undefined;

    if (!market) {
      return NextResponse.json({ error: "Market not found" }, { status: 404 });
    }

    const recentTrades = db
      .prepare(
        `
        SELECT t.id, t.side, t.action, t.points_amount, t.shares_amount, t.price_per_share, t.created_at,
               u.display_name
        FROM trades t
        JOIN users u ON u.id = t.user_id
        WHERE t.market_id = ?
        ORDER BY t.created_at DESC
        LIMIT 25
      `
      )
      .all(id);

    const priceHistory = db
      .prepare(
        `
        SELECT yes_prob, created_at
        FROM market_price_history
        WHERE market_id = ?
        ORDER BY created_at ASC
        LIMIT 100
      `
      )
      .all(id);

    const user = await getSessionUser();
    let userPositions: unknown[] = [];
    if (user) {
      userPositions = db
        .prepare(
          `
          SELECT id, side, shares, avg_cost, total_cost, settled, payout
          FROM positions
          WHERE user_id = ? AND market_id = ? AND shares > 0
        `
        )
        .all(user.id, id);
    }

    return NextResponse.json({
      market: serializeMarket(market),
      recentTrades,
      priceHistory,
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
    const db = getDb();

    const market = db.prepare("SELECT * FROM markets WHERE id = ?").get(id) as
      | Parameters<typeof serializeMarket>[0]
      | undefined;

    if (!market) {
      return NextResponse.json({ error: "Market not found" }, { status: 404 });
    }

    // Resolve and automatically settle all positions
    if (body?.outcome) {
      const outcome = String(body.outcome).toUpperCase() as ResolutionOutcome;
      if (!["YES", "NO", "CANCELLED"].includes(outcome)) {
        return NextResponse.json({ error: "Invalid outcome" }, { status: 400 });
      }
      const summary = resolveMarketAndSettle(id, outcome);
      const updated = db.prepare("SELECT * FROM markets WHERE id = ?").get(id) as Parameters<
        typeof serializeMarket
      >[0];
      return NextResponse.json({
        ok: true,
        market: serializeMarket(updated),
        settlement: summary,
      });
    }

    // Toggle OPEN / CLOSED status
    if (body?.status === "OPEN" || body?.status === "CLOSED") {
      if (market.status === "RESOLVED") {
        return NextResponse.json({ error: "Cannot reopen a resolved market" }, { status: 400 });
      }
      db.prepare("UPDATE markets SET status = ? WHERE id = ?").run(body.status, id);
      const updated = db.prepare("SELECT * FROM markets WHERE id = ?").get(id) as Parameters<
        typeof serializeMarket
      >[0];
      return NextResponse.json({ ok: true, market: serializeMarket(updated) });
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
