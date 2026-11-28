import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { ensureSchema, getDbClient } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ date: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await ensureSchema();
    const { date } = await context.params;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json({ error: "Invalid date" }, { status: 400 });
    }

    const db = getDbClient();
    await db.execute({
      sql: "DELETE FROM daily_logs WHERE user_id = ? AND date = ?",
      args: [user.id, date],
    });

    return NextResponse.json({ ok: true, date });
  } catch (err) {
    console.error("DELETE /api/daily/[date] error:", err);
    return NextResponse.json(
      { error: "Failed to delete daily log" },
      { status: 500 }
    );
  }
}
