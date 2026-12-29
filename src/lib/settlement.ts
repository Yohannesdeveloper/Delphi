import { generateId } from "./auth";
import { round2 } from "./amm";
import { getDb } from "./db";

export type ResolutionOutcome = "YES" | "NO" | "CANCELLED";

export interface SettlementSummary {
  marketId: string;
  outcome: ResolutionOutcome;
  settledPositions: number;
  winningPositions: number;
  totalPayout: number;
}

/**
 * Atomically resolves a market and settles all open user positions.
 * - YES/NO: each winning share pays out 1.00 pt.
 * - CANCELLED: refunds each position's total_cost.
 */
export function resolveMarketAndSettle(
  marketId: string,
  outcome: ResolutionOutcome
): SettlementSummary {
  const db = getDb();
  const now = new Date().toISOString();

  db.exec("BEGIN IMMEDIATE");
  try {
    const market = db
      .prepare("SELECT id, title, status FROM markets WHERE id = ?")
      .get(marketId) as { id: string; title: string; status: string } | undefined;

    if (!market) {
      throw new Error("Market not found");
    }
    if (market.status === "RESOLVED") {
      throw new Error("Market is already resolved");
    }

    db.prepare(
      `
      UPDATE markets
      SET status = 'RESOLVED', outcome = ?, resolved_at = ?
      WHERE id = ?
    `
    ).run(outcome, now, marketId);

    const positions = db
      .prepare(
        `
        SELECT id, user_id, side, shares, total_cost
        FROM positions
        WHERE market_id = ? AND settled = 0 AND shares > 0
      `
      )
      .all(marketId) as Array<{
      id: string;
      user_id: string;
      side: "YES" | "NO";
      shares: number;
      total_cost: number;
    }>;

    let winningPositions = 0;
    let totalPayout = 0;

    const getBalance = db.prepare("SELECT points_balance FROM users WHERE id = ?");
    const updateBalance = db.prepare("UPDATE users SET points_balance = ? WHERE id = ?");
    const settlePosition = db.prepare(
      "UPDATE positions SET settled = 1, payout = ?, updated_at = ? WHERE id = ?"
    );
    const insertWalletTx = db.prepare(`
      INSERT INTO wallet_transactions (id, user_id, type, amount, balance_after, reference_id, note, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const pos of positions) {
      let payout = 0;
      let txType: "SETTLEMENT_PAYOUT" | "REFUND" | null = null;
      let note = "";

      if (outcome === "CANCELLED") {
        payout = round2(pos.total_cost);
        txType = "REFUND";
        note = `Refund for cancelled market: ${market.title.slice(0, 60)}`;
      } else if (pos.side === outcome) {
        payout = round2(pos.shares * 1.0);
        txType = "SETTLEMENT_PAYOUT";
        note = `Won ${pos.side} on: ${market.title.slice(0, 60)}`;
        winningPositions += 1;
      }

      settlePosition.run(payout, now, pos.id);

      if (payout > 0 && txType) {
        const userRow = getBalance.get(pos.user_id) as { points_balance: number } | undefined;
        if (userRow) {
          const newBalance = round2(userRow.points_balance + payout);
          updateBalance.run(newBalance, pos.user_id);
          insertWalletTx.run(
            generateId("wtx"),
            pos.user_id,
            txType,
            payout,
            newBalance,
            marketId,
            note,
            now
          );
          totalPayout = round2(totalPayout + payout);
        }
      }
    }

    db.exec("COMMIT");

    return {
      marketId,
      outcome,
      settledPositions: positions.length,
      winningPositions,
      totalPayout,
    };
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}
