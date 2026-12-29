import { NextResponse } from "next/server";
import { generateId, getSessionUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";

const FAUCET_AMOUNT = 500;

export async function POST() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Sign in first to claim points." }, { status: 401 });
    }

    const supabase = getSupabaseAdmin();
    const { data: newBalance, error } = await supabase.rpc("delphi_wallet_topup", {
      p_user_id: user.id,
      p_amount: FAUCET_AMOUNT,
      p_wtx_id: generateId("wtx"),
    });

    if (error) {
      throw new Error(error.message);
    }

    return NextResponse.json({
      ok: true,
      added: FAUCET_AMOUNT,
      newBalance,
    });
  } catch (err) {
    console.error("POST /api/wallet/topup error:", err);
    return NextResponse.json({ error: "Top-up failed" }, { status: 500 });
  }
}
