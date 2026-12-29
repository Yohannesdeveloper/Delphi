import { NextRequest, NextResponse } from "next/server";
import { quoteBuy, quoteSell, round2, round4 } from "@/lib/amm";
import { generateId, getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { serializeMarket } from "../../route";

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

    const db = getDb();
    const now = new Date().toISOString();

    db.exec("BEGIN IMMEDIATE");
    try {
      const market = db.prepare("SELECT * FROM markets WHERE id = ?").get(marketId) as
        | (Parameters<typeof serializeMarket>[0] & { closes_at: string })
        | undefined;

      if (!market) {
        db.exec("ROLLBACK");
        return NextResponse.json({ error: "Market not found." }, { status: 404 });
      }
      if (market.status !== "OPEN") {
        db.exec("ROLLBACK");
        return NextResponse.json({ error: "This market is no longer open for trading." }, { status: 400 });
      }
      if (market.closes_at <= now) {
        db.exec("ROLLBACK");
        return NextResponse.json({ error: "This market has passed its closing time." }, { status: 400 });
      }

      const freshUser = db
        .prepare("SELECT id, points_balance FROM users WHERE id = ?")
        .get(user.id) as { id: string; points_balance: number };

      if (action === "BUY") {
        const pointsAmount = round2(amount);
        if (pointsAmount < 5) {
          db.exec("ROLLBACK");
          return NextResponse.json({ error: "Minimum trade is 5 points." }, { status: 400 });
        }
        if (freshUser.points_balance < pointsAmount) {
          db.exec("ROLLBACK");
          return NextResponse.json({ error: "Insufficient points balance." }, { status: 400 });
        }

        const quote = quoteBuy(
          { yesPool: market.yes_pool, noPool: market.no_pool },
          side,
          pointsAmount
        );

        const existingTrader = db
          .prepare("SELECT 1 FROM trades WHERE user_id = ? AND market_id = ? LIMIT 1")
          .get(user.id, marketId);
        const traderIncrement = existingTrader ? 0 : 1;

        db.prepare(
          `
          UPDATE markets
          SET yes_pool = ?, no_pool = ?, volume_points = volume_points + ?, traders_count = traders_count + ?
          WHERE id = ?
        `
        ).run(quote.newYesPool, quote.newNoPool, pointsAmount, traderIncrement, marketId);

        const existingPos = db
          .prepare("SELECT id, shares, total_cost FROM positions WHERE user_id = ? AND market_id = ? AND side = ?")
          .get(user.id, marketId, side) as
          | { id: string; shares: number; total_cost: number }
          | undefined;

        if (existingPos) {
          const newShares = round4(existingPos.shares + quote.sharesOut);
          const newTotalCost = round2(existingPos.total_cost + pointsAmount);
          const newAvgCost = round4(newTotalCost / newShares);
          db.prepare(
            "UPDATE positions SET shares = ?, avg_cost = ?, total_cost = ?, updated_at = ? WHERE id = ?"
          ).run(newShares, newAvgCost, newTotalCost, now, existingPos.id);
        } else {
          db.prepare(
            `
            INSERT INTO positions (id, user_id, market_id, side, shares, avg_cost, total_cost, settled, payout, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?)
          `
          ).run(
            generateId("pos"),
            user.id,
            marketId,
            side,
            quote.sharesOut,
            quote.avgPrice,
            pointsAmount,
            now
          );
        }

        const tradeId = generateId("trd");
        db.prepare(
          `
          INSERT INTO trades (id, user_id, market_id, side, action, points_amount, shares_amount, price_per_share, created_at)
          VALUES (?, ?, ?, ?, 'BUY', ?, ?, ?, ?)
        `
        ).run(tradeId, user.id, marketId, side, pointsAmount, quote.sharesOut, quote.avgPrice, now);

        const newBalance = round2(freshUser.points_balance - pointsAmount);
        db.prepare("UPDATE users SET points_balance = ? WHERE id = ?").run(newBalance, user.id);

        db.prepare(
          `
          INSERT INTO wallet_transactions (id, user_id, type, amount, balance_after, reference_id, note, created_at)
          VALUES (?, ?, 'TRADE_BUY', ?, ?, ?, ?, ?)
        `
        ).run(
          generateId("wtx"),
          user.id,
          -pointsAmount,
          newBalance,
          tradeId,
          `Bought ${quote.sharesOut.toFixed(2)} ${side} shares`,
          now
        );

        db.prepare(
          `
          INSERT INTO market_price_history (id, market_id, yes_prob, created_at)
          VALUES (?, ?, ?, ?)
        `
        ).run(generateId("mph"), marketId, quote.newYesProb, now);

        db.exec("COMMIT");

        const updatedMarket = db.prepare("SELECT * FROM markets WHERE id = ?").get(marketId) as Parameters<
          typeof serializeMarket
        >[0];

        return NextResponse.json({
          ok: true,
          action: "BUY",
          side,
          pointsAmount,
          sharesAmount: quote.sharesOut,
          avgPrice: quote.avgPrice,
          newBalance,
          market: serializeMarket(updatedMarket),
        });
      } else {
        // SELL shares
        const sharesAmount = round4(amount);
        const existingPos = db
          .prepare("SELECT id, shares, total_cost FROM positions WHERE user_id = ? AND market_id = ? AND side = ?")
          .get(user.id, marketId, side) as
          | { id: string; shares: number; total_cost: number }
          | undefined;

        if (!existingPos || existingPos.shares < sharesAmount) {
          db.exec("ROLLBACK");
          return NextResponse.json({ error: "Insufficient shares to sell." }, { status: 400 });
        }

        const quote = quoteSell(
          { yesPool: market.yes_pool, noPool: market.no_pool },
          side,
          sharesAmount
        );

        db.prepare(
          `
          UPDATE markets
          SET yes_pool = ?, no_pool = ?, volume_points = volume_points + ?
          WHERE id = ?
        `
        ).run(quote.newYesPool, quote.newNoPool, quote.pointsOut, marketId);

        const remainingShares = round4(existingPos.shares - sharesAmount);
        const costFraction = remainingShares / existingPos.shares;
        const remainingCost = remainingShares > 0.0001 ? round2(existingPos.total_cost * costFraction) : 0;
        const newAvgCost = remainingShares > 0.0001 ? round4(remainingCost / remainingShares) : 0;

        db.prepare(
          "UPDATE positions SET shares = ?, avg_cost = ?, total_cost = ?, updated_at = ? WHERE id = ?"
        ).run(remainingShares > 0.0001 ? remainingShares : 0, newAvgCost, remainingCost, now, existingPos.id);

        const tradeId = generateId("trd");
        db.prepare(
          `
          INSERT INTO trades (id, user_id, market_id, side, action, points_amount, shares_amount, price_per_share, created_at)
          VALUES (?, ?, ?, ?, 'SELL', ?, ?, ?, ?)
        `
        ).run(tradeId, user.id, marketId, side, quote.pointsOut, sharesAmount, quote.avgPrice, now);

        const newBalance = round2(freshUser.points_balance + quote.pointsOut);
        db.prepare("UPDATE users SET points_balance = ? WHERE id = ?").run(newBalance, user.id);

        db.prepare(
          `
          INSERT INTO wallet_transactions (id, user_id, type, amount, balance_after, reference_id, note, created_at)
          VALUES (?, ?, 'TRADE_SELL', ?, ?, ?, ?, ?)
        `
        ).run(
          generateId("wtx"),
          user.id,
          quote.pointsOut,
          newBalance,
          tradeId,
          `Sold ${sharesAmount.toFixed(2)} ${side} shares`,
          now
        );

        db.prepare(
          `
          INSERT INTO market_price_history (id, market_id, yes_prob, created_at)
          VALUES (?, ?, ?, ?)
        `
        ).run(generateId("mph"), marketId, quote.newYesProb, now);

        db.exec("COMMIT");

        const updatedMarket = db.prepare("SELECT * FROM markets WHERE id = ?").get(marketId) as Parameters<
          typeof serializeMarket
        >[0];

        return NextResponse.json({
          ok: true,
          action: "SELL",
          side,
          pointsAmount: quote.pointsOut,
          sharesAmount,
          avgPrice: quote.avgPrice,
          newBalance,
          market: serializeMarket(updatedMarket),
        });
      }
    } catch (txErr) {
      db.exec("ROLLBACK");
      throw txErr;
    }
  } catch (err) {
    console.error("POST /api/markets/[id]/trade error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Trade failed" },
      { status: 500 }
    );
  }
}
