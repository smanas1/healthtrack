import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { ensureUserSettingsRow, fetchUserState, getDbClient } from "@/lib/db";
import {
  DEFAULT_SETTINGS,
  type DailyEntry,
  type PanicEpisode,
} from "@/lib/types";
import type { InStatement } from "@libsql/client";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await ensureUserSettingsRow(user.id);
    const body = (await req.json()) as {
      settings?: Partial<typeof DEFAULT_SETTINGS>;
      daily?: Record<string, Partial<DailyEntry>>;
      episodes?: Partial<PanicEpisode>[];
    };

    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Invalid JSON backup" },
        { status: 400 }
      );
    }

    const s = { ...DEFAULT_SETTINGS, ...(body.settings || {}) };
    const statements: InStatement[] = [
      { sql: "DELETE FROM daily_logs WHERE user_id = ?", args: [user.id] },
      { sql: "DELETE FROM panic_episodes WHERE user_id = ?", args: [user.id] },
      {
        sql: `UPDATE settings SET
          night_mode = ?,
          target_weight = ?,
          height_cm = ?,
          weight_reminder_time = ?,
          med_reminder_time = ?,
          notifications_enabled = ?,
          last_weight_notified = ?,
          last_med_notified = ?,
          updated_at = datetime('now')
        WHERE user_id = ?`,
        args: [
          s.nightMode ? 1 : 0,
          s.targetWeight ?? null,
          s.heightCm ?? null,
          s.weightReminderTime || "08:00",
          s.medReminderTime || "22:00",
          s.notificationsEnabled ? 1 : 0,
          s.lastWeightNotified || "",
          s.lastMedNotified || "",
          user.id,
        ],
      },
    ];

    if (body.daily && typeof body.daily === "object") {
      for (const [key, entry] of Object.entries(body.daily)) {
        const date = entry?.date || key;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
        statements.push({
          sql: `INSERT INTO daily_logs (
            user_id, date, anxiety, mood, med_taken, med_time, weight, water, sleep, walk, caffeine, appetite, notes, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
          args: [
            user.id,
            date,
            entry.anxiety ?? null,
            entry.mood ?? null,
            entry.medTaken ? 1 : 0,
            entry.medTime ?? null,
            entry.weight ?? null,
            entry.water ?? 0,
            entry.sleep ?? null,
            entry.walk ?? null,
            entry.caffeine ?? null,
            entry.appetite ?? null,
            entry.notes || "",
          ],
        });
      }
    }

    if (Array.isArray(body.episodes)) {
      for (const ep of body.episodes) {
        if (!ep || !ep.id) continue;
        statements.push({
          sql: `INSERT INTO panic_episodes (
            id, user_id, datetime, intensity, duration, symptoms, triggers, helped, note
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            String(ep.id),
            user.id,
            String(ep.datetime || new Date().toISOString().slice(0, 16)),
            Math.min(10, Math.max(1, Number(ep.intensity) || 5)),
            Math.max(1, Math.round(Number(ep.duration) || 10)),
            JSON.stringify(Array.isArray(ep.symptoms) ? ep.symptoms : []),
            JSON.stringify(Array.isArray(ep.triggers) ? ep.triggers : []),
            JSON.stringify(Array.isArray(ep.helped) ? ep.helped : []),
            String(ep.note || ""),
          ],
        });
      }
    }

    const db = getDbClient();
    await db.batch(statements, "write");

    const updated = await fetchUserState(user.id);
    return NextResponse.json(updated);
  } catch (err) {
    console.error("POST /api/import error:", err);
    return NextResponse.json(
      { error: "Failed to import backup" },
      { status: 500 }
    );
  }
}
