import { NextRequest, NextResponse } from "next/server";
import { getProbabilities } from "@/lib/amm";
import { generateId, getSessionUser } from "@/lib/auth";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";

export interface MarketRow {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  resolution_source: string;
  closes_at: string;
  status: string;
  outcome: string | null;
  yes_pool: number;
  no_pool: number;
  volume_points: number;
  traders_count: number;
  featured: number;
  image_url: string | null;
  created_by: string | null;
  created_at: string;
  resolved_at: string | null;
}

export function serializeMarket(m: MarketRow) {
  const { yesProb, noProb } = getProbabilities({
    yesPool: m.yes_pool,
    noPool: m.no_pool,
  });
  return {
    ...m,
    yesProb,
    noProb,
    yesPercent: Math.round(yesProb * 100),
    noPercent: Math.round(noProb * 100),
  };
}

export async function GET(req: NextRequest) {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json({ markets: [] });
    }

    const { searchParams } = new URL(req.url);
    const category = searchParams.get("category");
    const status = searchParams.get("status");
    const q = searchParams.get("q")?.trim();
    const includeHistory = searchParams.get("includeHistory") === "1";

    const supabase = getSupabaseAdmin();
    let query = supabase.from("markets").select("*");

    if (category && category !== "All") {
      query = query.eq("category", category);
    }
    if (status && status !== "ALL") {
      query = query.eq("status", status);
    }
    if (q) {
      query = query.or(`title.ilike.%${q}%,description.ilike.%${q}%`);
    }

    const { data, error } = await query
      .order("featured", { ascending: false })
      .order("volume_points", { ascending: false })
      .order("created_at", { ascending: false });

    if (error) throw error;

    const statusOrder: Record<string, number> = { OPEN: 0, CLOSED: 1, RESOLVED: 2 };
    const sorted = ((data ?? []) as MarketRow[]).sort(
      (a, b) => (statusOrder[a.status] ?? 9) - (statusOrder[b.status] ?? 9)
    );

    if (!includeHistory) {
      return NextResponse.json({
        markets: sorted.map(serializeMarket),
      });
    }

    const { data: historyRows } = await supabase
      .from("market_price_history")
      .select("market_id, yes_prob")
      .order("created_at", { ascending: true });

    const sparkMap = new Map<string, number[]>();
    for (const h of historyRows ?? []) {
      const arr = sparkMap.get(h.market_id) ?? [];
      arr.push(Number(h.yes_prob));
      sparkMap.set(h.market_id, arr);
    }

    const enriched = sorted.map((r) => {
      const base = serializeMarket(r);
      const pts = (sparkMap.get(r.id) ?? []).slice(-14);
      const delta =
        pts.length >= 2 ? Math.round((pts[pts.length - 1] - pts[0]) * 1000) / 10 : 0;
      return { ...base, sparkline: pts, delta };
    });

    return NextResponse.json({ markets: enriched });
  } catch (err) {
    console.error("GET /api/markets error:", err);
    return NextResponse.json({ error: "Failed to load markets" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user || user.role !== "admin") {
      return NextResponse.json({ error: "Admin access required" }, { status: 403 });
    }

    const body = await req.json();
    const title = String(body?.title ?? "").trim();
    const description = String(body?.description ?? "").trim();
    const category = String(body?.category ?? "Economy").trim();
    const resolutionSource = String(body?.resolutionSource ?? "").trim();
    const closesAt = String(body?.closesAt ?? "").trim();
    const initialYesPercent = Number(body?.initialYesPercent ?? 50);
    const featured = body?.featured ? 1 : 0;
    const rawImage = typeof body?.imageUrl === "string" ? body.imageUrl.trim() : "";
    const imageUrl =
      rawImage &&
      (rawImage.startsWith("data:image/") ||
        rawImage.startsWith("https://") ||
        rawImage.startsWith("http://")) &&
      rawImage.length <= 500_000
        ? rawImage
        : null;

    if (title.length < 10) {
      return NextResponse.json({ error: "Title must be at least 10 characters." }, { status: 400 });
    }
    if (description.length < 15) {
      return NextResponse.json({ error: "Description must be at least 15 characters." }, { status: 400 });
    }
    if (!resolutionSource) {
      return NextResponse.json({ error: "Resolution source is required." }, { status: 400 });
    }
    const closesDate = new Date(closesAt);
    if (Number.isNaN(closesDate.getTime())) {
      return NextResponse.json({ error: "Valid closing date is required." }, { status: 400 });
    }

    const clampedYesPct = Math.min(90, Math.max(10, initialYesPercent));
    const noPool = Math.round((clampedYesPct / 100) * 2000);
    const yesPool = 2000 - noPool;

    const id = generateId("mkt");
    const slugBase = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 48);
    const slug = `${slugBase}-${id.slice(-4)}`;
    const now = new Date().toISOString();

    const supabase = getSupabaseAdmin();
    const { data: created, error } = await supabase
      .from("markets")
      .insert({
        id,
        slug,
        title,
        description,
        category,
        resolution_source: resolutionSource,
        closes_at: closesDate.toISOString(),
        status: "OPEN",
        outcome: null,
        yes_pool: yesPool,
        no_pool: noPool,
        volume_points: 0,
        traders_count: 0,
        featured,
        ...(imageUrl ? { image_url: imageUrl } : {}),
        created_by: user.id,
        created_at: now,
      })
      .select("*")
      .single();

    if (error || !created) {
      throw new Error(error?.message || "Failed to create market");
    }

    const serialized = serializeMarket(created as MarketRow);

    // Seed a realistic 12-point opening zigzag ending at the initial probability
    const baseMs = Date.now();
    const historyBatch = [];
    let p = Math.min(0.92, Math.max(0.08, serialized.yesProb - 0.04));
    for (let i = 11; i >= 0; i--) {
      const t = new Date(baseMs - i * 3600 * 1000).toISOString();
      if (i === 0) {
        p = serialized.yesProb;
      } else {
        const zig = (i % 2 === 0 ? 1 : -1) * 0.025 + ((serialized.yesProb - p) * 0.25);
        p = Math.min(0.97, Math.max(0.03, Math.round((p + zig) * 1000) / 1000));
      }
      historyBatch.push({
        id: generateId("mph"),
        market_id: id,
        yes_prob: p,
        created_at: t,
      });
    }
    await supabase.from("market_price_history").insert(historyBatch);

    return NextResponse.json({ ok: true, market: serialized }, { status: 201 });
  } catch (err) {
    console.error("POST /api/markets error:", err);
    return NextResponse.json({ error: "Failed to create market" }, { status: 500 });
  }
}
