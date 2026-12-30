import { NextRequest, NextResponse } from "next/server";
import { generateId, getSessionUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const scope = searchParams.get("scope");
    const supabase = getSupabaseAdmin();

    if (scope === "admin") {
      if (user.role !== "admin") {
        return NextResponse.json({ error: "Admin access required" }, { status: 403 });
      }
      const { data, error } = await supabase
        .from("deposits")
        .select("*, users(display_name, phone)")
        .order("created_at", { ascending: false })
        .limit(60);

      if (error) throw error;

      const deposits = (data ?? []).map((d: Record<string, unknown>) => {
        const u = d.users as { display_name?: string; phone?: string } | null;
        return {
          ...d,
          user_name: u?.display_name ?? "Trader",
          user_phone: u?.phone ?? "",
        };
      });

      return NextResponse.json({ deposits });
    }

    const { data, error } = await supabase
      .from("deposits")
      .select("id, method, amount_etb, points_amount, reference_text, status, admin_note, created_at, reviewed_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(25);

    if (error) throw error;
    return NextResponse.json({ deposits: data ?? [] });
  } catch (err) {
    console.error("GET /api/deposits error:", err);
    return NextResponse.json({ error: "Failed to load deposits" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Sign in first to submit a deposit." }, { status: 401 });
    }

    const body = await req.json();
    const method = String(body?.method ?? "").toUpperCase();
    const amountEtb = Number(body?.amountEtb ?? 0);
    const referenceText = String(body?.referenceText ?? "").trim().slice(0, 80);
    const screenshotData = String(body?.screenshotData ?? "");

    if (method !== "TELEBIRR" && method !== "CBE") {
      return NextResponse.json({ error: "Select Telebirr or CBE." }, { status: 400 });
    }
    if (!Number.isFinite(amountEtb) || amountEtb < 100) {
      return NextResponse.json({ error: "Minimum deposit is 100 ETB." }, { status: 400 });
    }
    if (!screenshotData.startsWith("data:image/")) {
      return NextResponse.json({ error: "Please attach a valid payment screenshot image." }, { status: 400 });
    }
    if (screenshotData.length > 3_000_000) {
      return NextResponse.json({ error: "Screenshot is too large. Please use a smaller image." }, { status: 400 });
    }

    const pointsAmount = Math.round(amountEtb * 100) / 100;
    const supabase = getSupabaseAdmin();
    const id = generateId("dep");

    const { data, error } = await supabase
      .from("deposits")
      .insert({
        id,
        user_id: user.id,
        method,
        amount_etb: pointsAmount,
        points_amount: pointsAmount,
        reference_text: referenceText || null,
        screenshot_data: screenshotData,
        status: "PENDING",
        created_at: new Date().toISOString(),
      })
      .select("id, method, amount_etb, points_amount, reference_text, status, created_at")
      .single();

    if (error) {
      const msg =
        error.code === "PGRST205"
          ? "Deposits table not found in Supabase. Run supabase/migrations/002_deposits.sql in your Supabase SQL Editor."
          : error.message;
      return NextResponse.json({ error: msg }, { status: 500 });
    }

    return NextResponse.json({ ok: true, deposit: data }, { status: 201 });
  } catch (err) {
    console.error("POST /api/deposits error:", err);
    const msg =
      err && typeof err === "object" && "message" in err
        ? String((err as { message: unknown }).message)
        : "Failed to submit deposit";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
