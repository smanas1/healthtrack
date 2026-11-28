import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { ensureSchema, getDbClient } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await ensureSchema();
    const body = (await req.json()) as Record<string, unknown>;

    const id =
      typeof body.id === "string" && body.id.trim()
        ? body.id.trim()
        : `ep_${Date.now()}`;
    const datetime =
      typeof body.datetime === "string" && body.datetime
        ? body.datetime
        : new Date().toISOString().slice(0, 16);
    const intensity = Math.min(10, Math.max(1, Number(body.intensity) || 5));
    const duration = Math.max(1, Math.round(Number(body.duration) || 10));
    const symptoms = Array.isArray(body.symptoms) ? body.symptoms.map(String) : [];
    const triggers = Array.isArray(body.triggers) ? body.triggers.map(String) : [];
    const helped = Array.isArray(body.helped) ? body.helped.map(String) : [];
    const note = typeof body.note === "string" ? body.note.trim() : "";

    const db = getDbClient();
    await db.execute({
      sql: `INSERT INTO panic_episodes (id, user_id, datetime, intensity, duration, symptoms, triggers, helped, note)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(user_id, id) DO UPDATE SET
              datetime = excluded.datetime,
              intensity = excluded.intensity,
              duration = excluded.duration,
              symptoms = excluded.symptoms,
              triggers = excluded.triggers,
              helped = excluded.helped,
              note = excluded.note`,
      args: [
        id,
        user.id,
        datetime,
        intensity,
        duration,
        JSON.stringify(symptoms),
        JSON.stringify(triggers),
        JSON.stringify(helped),
        note,
      ],
    });

    return NextResponse.json(
      {
        episode: {
          id,
          datetime,
          intensity,
          duration,
          symptoms,
          triggers,
          helped,
          note,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/episodes error:", err);
    return NextResponse.json(
      { error: "Failed to save panic episode" },
      { status: 500 }
    );
  }
}
