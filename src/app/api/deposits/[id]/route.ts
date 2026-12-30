import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";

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
    const decision = String(body?.decision ?? "").toUpperCase();
    const adminNote = body?.adminNote ? String(body.adminNote).trim().slice(0, 120) : null;

    if (decision !== "APPROVED" && decision !== "REJECTED") {
      return NextResponse.json({ error: "Decision must be APPROVED or REJECTED." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase.rpc("delphi_review_deposit", {
      p_deposit_id: id,
      p_decision: decision,
      p_admin_note: adminNote,
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ ok: true, result: data });
  } catch (err) {
    console.error("PATCH /api/deposits/[id] error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to review deposit" },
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
    const { error } = await supabase.from("deposits").delete().eq("id", id);
    if (error) throw error;

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/deposits/[id] error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete deposit" },
      { status: 500 }
    );
  }
}
