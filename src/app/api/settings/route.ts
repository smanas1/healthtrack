import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { ensureUserSettingsRow, getDbClient, mapSettingsRow } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function PATCH(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await ensureUserSettingsRow(user.id);
    const body = (await req.json()) as Record<string, unknown>;
    const db = getDbClient();

    const currentRes = await db.execute({
      sql: "SELECT * FROM settings WHERE user_id = ?",
      args: [user.id],
    });
    const current = mapSettingsRow(
      currentRes.rows[0] as Record<string, unknown> | undefined
    );

    const next = {
      nightMode:
        typeof body.nightMode === "boolean"
          ? body.nightMode
          : current.nightMode,
      targetWeight:
        body.targetWeight === null
          ? null
          : typeof body.targetWeight === "number" &&
            !Number.isNaN(body.targetWeight)
          ? Number(body.targetWeight.toFixed(1))
          : current.targetWeight,
      heightCm:
        body.heightCm === null
          ? null
          : typeof body.heightCm === "number" && !Number.isNaN(body.heightCm)
          ? Math.round(body.heightCm)
          : current.heightCm,
      weightReminderTime:
        typeof body.weightReminderTime === "string" && body.weightReminderTime
          ? body.weightReminderTime
          : current.weightReminderTime,
      medReminderTime:
        typeof body.medReminderTime === "string" && body.medReminderTime
          ? body.medReminderTime
          : current.medReminderTime,
      notificationsEnabled:
        typeof body.notificationsEnabled === "boolean"
          ? body.notificationsEnabled
          : current.notificationsEnabled,
      lastWeightNotified:
        typeof body.lastWeightNotified === "string"
          ? body.lastWeightNotified
          : current.lastWeightNotified,
      lastMedNotified:
        typeof body.lastMedNotified === "string"
          ? body.lastMedNotified
          : current.lastMedNotified,
    };

    await db.execute({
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
        next.nightMode ? 1 : 0,
        next.targetWeight,
        next.heightCm,
        next.weightReminderTime,
        next.medReminderTime,
        next.notificationsEnabled ? 1 : 0,
        next.lastWeightNotified,
        next.lastMedNotified,
        user.id,
      ],
    });

    return NextResponse.json({ settings: next });
  } catch (err) {
    console.error("PATCH /api/settings error:", err);
    return NextResponse.json(
      { error: "Failed to update settings" },
      { status: 500 }
    );
  }
}
