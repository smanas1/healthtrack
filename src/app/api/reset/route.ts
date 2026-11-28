import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { ensureUserSettingsRow, fetchUserState, getDbClient } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await ensureUserSettingsRow(user.id);
    const db = getDbClient();

    await db.batch(
      [
        { sql: "DELETE FROM daily_logs WHERE user_id = ?", args: [user.id] },
        { sql: "DELETE FROM panic_episodes WHERE user_id = ?", args: [user.id] },
        {
          sql: `UPDATE settings SET
            night_mode = 0,
            target_weight = NULL,
            height_cm = NULL,
            weight_reminder_time = '08:00',
            med_reminder_time = '22:00',
            notifications_enabled = 0,
            last_weight_notified = '',
            last_med_notified = '',
            updated_at = datetime('now')
          WHERE user_id = ?`,
          args: [user.id],
        },
      ],
      "write"
    );

    const state = await fetchUserState(user.id);
    return NextResponse.json(state);
  } catch (err) {
    console.error("POST /api/reset error:", err);
    return NextResponse.json(
      { error: "Failed to reset database" },
      { status: 500 }
    );
  }
}
