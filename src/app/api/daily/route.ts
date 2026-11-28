import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { ensureSchema, getDbClient, mapDailyRow } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function PUT(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await ensureSchema();
    const body = (await req.json()) as Record<string, unknown>;
    const date = typeof body.date === "string" ? body.date.trim() : "";

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json(
        { error: "Valid YYYY-MM-DD date is required" },
        { status: 400 }
      );
    }

    const db = getDbClient();
    const existingRes = await db.execute({
      sql: "SELECT * FROM daily_logs WHERE user_id = ? AND date = ?",
      args: [user.id, date],
    });
    const existing = existingRes.rows[0]
      ? mapDailyRow(existingRes.rows[0] as Record<string, unknown>)
      : null;

    const anxiety =
      body.anxiety === undefined
        ? existing?.anxiety ?? null
        : body.anxiety === null
        ? null
        : Number(body.anxiety);
    const mood =
      body.mood === undefined
        ? existing?.mood ?? null
        : typeof body.mood === "string"
        ? body.mood
        : null;
    const medTaken =
      body.medTaken === undefined
        ? existing?.medTaken ?? false
        : Boolean(body.medTaken);
    const medTime =
      body.medTime === undefined
        ? existing?.medTime ?? null
        : typeof body.medTime === "string"
        ? body.medTime
        : null;
    const weight =
      body.weight === undefined
        ? existing?.weight ?? null
        : body.weight === null
        ? null
        : Number(Number(body.weight).toFixed(1));
    const water =
      body.water === undefined
        ? existing?.water ?? 0
        : Math.max(0, Math.round(Number(body.water) || 0));
    const sleep =
      body.sleep === undefined
        ? existing?.sleep ?? null
        : body.sleep === null
        ? null
        : Number(Number(body.sleep).toFixed(1));
    const walk =
      body.walk === undefined
        ? existing?.walk ?? null
        : body.walk === null
        ? null
        : Math.max(0, Math.round(Number(body.walk)));
    const caffeine =
      body.caffeine === undefined
        ? existing?.caffeine ?? null
        : typeof body.caffeine === "string"
        ? body.caffeine
        : null;
    const appetite =
      body.appetite === undefined
        ? existing?.appetite ?? null
        : typeof body.appetite === "string"
        ? body.appetite
        : null;
    const notes =
      body.notes === undefined
        ? existing?.notes ?? ""
        : typeof body.notes === "string"
        ? body.notes
        : "";

    await db.execute({
      sql: `INSERT INTO daily_logs (
        user_id, date, anxiety, mood, med_taken, med_time, weight, water, sleep, walk, caffeine, appetite, notes, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(user_id, date) DO UPDATE SET
        anxiety = excluded.anxiety,
        mood = excluded.mood,
        med_taken = excluded.med_taken,
        med_time = excluded.med_time,
        weight = excluded.weight,
        water = excluded.water,
        sleep = excluded.sleep,
        walk = excluded.walk,
        caffeine = excluded.caffeine,
        appetite = excluded.appetite,
        notes = excluded.notes,
        updated_at = datetime('now')`,
      args: [
        user.id,
        date,
        anxiety,
        mood,
        medTaken ? 1 : 0,
        medTime,
        weight,
        water,
        sleep,
        walk,
        caffeine,
        appetite,
        notes,
      ],
    });

    return NextResponse.json({
      entry: {
        date,
        anxiety,
        mood,
        medTaken,
        medTime,
        weight,
        water,
        sleep,
        walk,
        caffeine,
        appetite,
        notes,
      },
    });
  } catch (err) {
    console.error("PUT /api/daily error:", err);
    return NextResponse.json(
      { error: "Failed to save daily log" },
      { status: 500 }
    );
  }
}
