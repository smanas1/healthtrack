import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { ensureSchema, getDbClient } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await ensureSchema();
    const { id } = await context.params;
    if (!id) {
      return NextResponse.json(
        { error: "Episode ID required" },
        { status: 400 }
      );
    }

    const db = getDbClient();
    await db.execute({
      sql: "DELETE FROM panic_episodes WHERE user_id = ? AND id = ?",
      args: [user.id, id],
    });

    return NextResponse.json({ ok: true, id });
  } catch (err) {
    console.error("DELETE /api/episodes/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to delete episode" },
      { status: 500 }
    );
  }
}
