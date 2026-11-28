import { NextResponse } from "next/server";
import { ensureSchema, getDbClient } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    await ensureSchema();
    const db = getDbClient();
    await db.execute("SELECT 1");
    return NextResponse.json({ ok: true, database: "turso" });
  } catch (err) {
    console.error("Healthcheck error:", err);
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Database error" },
      { status: 500 }
    );
  }
}
