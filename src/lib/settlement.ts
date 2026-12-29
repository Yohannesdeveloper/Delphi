import { getSupabaseAdmin } from "./supabase";

export type ResolutionOutcome = "YES" | "NO" | "CANCELLED";

export interface SettlementSummary {
  marketId: string;
  outcome: ResolutionOutcome;
  settledPositions: number;
  winningPositions: number;
  totalPayout: number;
}

export async function resolveMarketAndSettle(
  marketId: string,
  outcome: ResolutionOutcome
): Promise<SettlementSummary> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.rpc("delphi_resolve_market", {
    p_market_id: marketId,
    p_outcome: outcome,
  });

  if (error) {
    throw new Error(error.message || "Failed to settle market");
  }

  return data as SettlementSummary;
}
