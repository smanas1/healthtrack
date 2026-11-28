import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { fetchUserState } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const state = await fetchUserState(user.id);
    return NextResponse.json({ user, state });
  } catch (err) {
    console.error("GET /api/state error:", err);
    return NextResponse.json(
      { error: "Failed to load state from Turso" },
      { status: 500 }
    );
  }
}
