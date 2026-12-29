import { NextResponse } from "next/server";
import { round2 } from "@/lib/amm";
import { generateId, getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

const FAUCET_AMOUNT = 500;

export async function POST() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Sign in first to claim points." }, { status: 401 });
    }

    const db = getDb();
    const now = new Date().toISOString();

    db.exec("BEGIN IMMEDIATE");
    try {
      const fresh = db
        .prepare("SELECT points_balance FROM users WHERE id = ?")
        .get(user.id) as { points_balance: number };

      const newBalance = round2(fresh.points_balance + FAUCET_AMOUNT);
      db.prepare("UPDATE users SET points_balance = ? WHERE id = ?").run(newBalance, user.id);

      db.prepare(
        `
        INSERT INTO wallet_transactions (id, user_id, type, amount, balance_after, reference_id, note, created_at)
        VALUES (?, ?, 'FAUCET_TOPUP', ?, ?, NULL, 'Demo points top-up (+500 pts)', ?)
      `
      ).run(generateId("wtx"), user.id, FAUCET_AMOUNT, newBalance, now);

      db.exec("COMMIT");

      return NextResponse.json({
        ok: true,
        added: FAUCET_AMOUNT,
        newBalance,
      });
    } catch (txErr) {
      db.exec("ROLLBACK");
      throw txErr;
    }
  } catch (err) {
    console.error("POST /api/wallet/topup error:", err);
    return NextResponse.json({ error: "Top-up failed" }, { status: 500 });
  }
}
