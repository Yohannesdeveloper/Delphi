import { NextRequest, NextResponse } from "next/server";
import { getProbabilities } from "@/lib/amm";
import { generateId, getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

interface MarketRow {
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
    const { searchParams } = new URL(req.url);
    const category = searchParams.get("category");
    const status = searchParams.get("status");
    const q = searchParams.get("q")?.trim();

    const db = getDb();
    const conditions: string[] = [];
    const params: (string | number)[] = [];

    if (category && category !== "All") {
      conditions.push("category = ?");
      params.push(category);
    }
    if (status && status !== "ALL") {
      conditions.push("status = ?");
      params.push(status);
    }
    if (q) {
      conditions.push("(title LIKE ? OR description LIKE ?)");
      params.push(`%${q}%`, `%${q}%`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const rows = db
      .prepare(
        `
        SELECT * FROM markets
        ${whereClause}
        ORDER BY
          CASE status WHEN 'OPEN' THEN 0 WHEN 'CLOSED' THEN 1 ELSE 2 END,
          featured DESC,
          volume_points DESC,
          created_at DESC
      `
      )
      .all(...params) as unknown as MarketRow[];

    return NextResponse.json({
      markets: rows.map(serializeMarket),
    });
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
    // yesProb = noPool / (yesPool + noPool). Total pool = 2000.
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

    const db = getDb();
    db.prepare(
      `
      INSERT INTO markets (
        id, slug, title, description, category, resolution_source, closes_at,
        status, outcome, yes_pool, no_pool, volume_points, traders_count, featured,
        created_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'OPEN', NULL, ?, ?, 0, 0, ?, ?, ?)
    `
    ).run(
      id,
      slug,
      title,
      description,
      category,
      resolutionSource,
      closesDate.toISOString(),
      yesPool,
      noPool,
      featured,
      user.id,
      now
    );

    const created = db.prepare("SELECT * FROM markets WHERE id = ?").get(id) as unknown as MarketRow;
    const serialized = serializeMarket(created);

    db.prepare(
      `
      INSERT INTO market_price_history (id, market_id, yes_prob, created_at)
      VALUES (?, ?, ?, ?)
    `
    ).run(generateId("mph"), id, serialized.yesProb, now);

    return NextResponse.json({ ok: true, market: serialized }, { status: 201 });
  } catch (err) {
    console.error("POST /api/markets error:", err);
    return NextResponse.json({ error: "Failed to create market" }, { status: 500 });
  }
}
