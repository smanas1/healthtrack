import { createClient, type Client, type InStatement } from "@libsql/client";
import {
  DEFAULT_SETTINGS,
  type AppState,
  type DailyEntry,
  type PanicEpisode,
  type UserSettings,
} from "@/lib/types";

let clientInstance: Client | null = null;
let schemaInitialized = false;
let schemaInitPromise: Promise<void> | null = null;

export function getDbClient(): Client {
  if (clientInstance) return clientInstance;

  const url = process.env.TURSO_DATABASE_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN;

  if (!url) {
    throw new Error("TURSO_DATABASE_URL environment variable is missing.");
  }

  clientInstance = createClient({
    url,
    authToken,
  });

  return clientInstance;
}

async function tableHasColumn(
  db: Client,
  tableName: string,
  columnName: string
): Promise<boolean> {
  const res = await db.execute(`PRAGMA table_info(${tableName})`);
  return res.rows.some(
    (r) => String((r as Record<string, unknown>).name) === columnName
  );
}

async function tableExists(db: Client, tableName: string): Promise<boolean> {
  const res = await db.execute({
    sql: `SELECT name FROM sqlite_master WHERE type='table' AND name=?`,
    args: [tableName],
  });
  return res.rows.length > 0;
}

export async function ensureSchema(): Promise<void> {
  if (schemaInitialized) return;
  if (schemaInitPromise) return schemaInitPromise;

  schemaInitPromise = (async () => {
    const db = getDbClient();

    // Fast path for warm/already-migrated databases (saves round-trips on Vercel cold starts)
    const fastCheck = await db.batch(
      [
        `SELECT name FROM sqlite_master WHERE type='table' AND name='users'`,
        `PRAGMA table_info(settings)`,
      ],
      "read"
    );
    const hasUsersTable = fastCheck[0].rows.length > 0;
    const settingsHasUserId = fastCheck[1].rows.some(
      (r) => String((r as Record<string, unknown>).name) === "user_id"
    );
    if (hasUsersTable && settingsHasUserId) {
      schemaInitialized = true;
      return;
    }

    // 1. Auth tables
    await db.batch(
      [
        `CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          email TEXT NOT NULL UNIQUE,
          password_hash TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )`,
        `CREATE TABLE IF NOT EXISTS sessions (
          token TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          expires_at TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )`,
        `CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)`,
      ],
      "write"
    );

    // 2. Migrate legacy single-user tables if present without user_id
    const migrationStatements: InStatement[] = [];

    const hasOldSettings = await tableExists(db, "settings");
    if (hasOldSettings && !(await tableHasColumn(db, "settings", "user_id"))) {
      migrationStatements.push(`DROP TABLE IF EXISTS settings`);
    }

    const hasOldDaily = await tableExists(db, "daily_logs");
    if (hasOldDaily && !(await tableHasColumn(db, "daily_logs", "user_id"))) {
      migrationStatements.push(`DROP TABLE IF EXISTS daily_logs`);
    }

    const hasOldEpisodes = await tableExists(db, "panic_episodes");
    if (
      hasOldEpisodes &&
      !(await tableHasColumn(db, "panic_episodes", "user_id"))
    ) {
      migrationStatements.push(`DROP TABLE IF EXISTS panic_episodes`);
    }

    if (migrationStatements.length > 0) {
      await db.batch(migrationStatements, "write");
    }

    // 3. Create multi-user tables keyed by user_id
    await db.batch(
      [
        `CREATE TABLE IF NOT EXISTS settings (
          user_id TEXT PRIMARY KEY,
          night_mode INTEGER NOT NULL DEFAULT 0,
          target_weight REAL,
          height_cm INTEGER,
          weight_reminder_time TEXT NOT NULL DEFAULT '08:00',
          med_reminder_time TEXT NOT NULL DEFAULT '22:00',
          notifications_enabled INTEGER NOT NULL DEFAULT 0,
          last_weight_notified TEXT NOT NULL DEFAULT '',
          last_med_notified TEXT NOT NULL DEFAULT '',
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        )`,
        `CREATE TABLE IF NOT EXISTS daily_logs (
          user_id TEXT NOT NULL,
          date TEXT NOT NULL,
          anxiety INTEGER,
          mood TEXT,
          med_taken INTEGER NOT NULL DEFAULT 0,
          med_time TEXT,
          weight REAL,
          water INTEGER NOT NULL DEFAULT 0,
          sleep REAL,
          walk INTEGER,
          caffeine TEXT,
          appetite TEXT,
          notes TEXT NOT NULL DEFAULT '',
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          PRIMARY KEY (user_id, date)
        )`,
        `CREATE INDEX IF NOT EXISTS idx_daily_logs_user_date ON daily_logs(user_id, date ASC)`,
        `CREATE TABLE IF NOT EXISTS panic_episodes (
          id TEXT NOT NULL,
          user_id TEXT NOT NULL,
          datetime TEXT NOT NULL,
          intensity INTEGER NOT NULL,
          duration INTEGER NOT NULL,
          symptoms TEXT NOT NULL DEFAULT '[]',
          triggers TEXT NOT NULL DEFAULT '[]',
          helped TEXT NOT NULL DEFAULT '[]',
          note TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          PRIMARY KEY (user_id, id)
        )`,
        `CREATE INDEX IF NOT EXISTS idx_panic_episodes_user_dt ON panic_episodes(user_id, datetime DESC)`,
      ],
      "write"
    );

    schemaInitialized = true;
  })().catch((err) => {
    schemaInitPromise = null;
    throw err;
  });

  return schemaInitPromise;
}

function parseJsonArray(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map(String);
  if (typeof raw !== "string" || !raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function mapSettingsRow(
  row: Record<string, unknown> | undefined
): UserSettings {
  if (!row) return { ...DEFAULT_SETTINGS };
  return {
    nightMode: Boolean(row.night_mode),
    targetWeight:
      row.target_weight !== null && row.target_weight !== undefined
        ? Number(row.target_weight)
        : null,
    heightCm:
      row.height_cm !== null && row.height_cm !== undefined
        ? Number(row.height_cm)
        : null,
    weightReminderTime:
      typeof row.weight_reminder_time === "string" && row.weight_reminder_time
        ? row.weight_reminder_time
        : "08:00",
    medReminderTime:
      typeof row.med_reminder_time === "string" && row.med_reminder_time
        ? row.med_reminder_time
        : "22:00",
    notificationsEnabled: Boolean(row.notifications_enabled),
    lastWeightNotified:
      typeof row.last_weight_notified === "string"
        ? row.last_weight_notified
        : "",
    lastMedNotified:
      typeof row.last_med_notified === "string" ? row.last_med_notified : "",
  };
}

export function mapDailyRow(row: Record<string, unknown>): DailyEntry {
  return {
    date: String(row.date),
    anxiety:
      row.anxiety !== null && row.anxiety !== undefined
        ? Number(row.anxiety)
        : null,
    mood: typeof row.mood === "string" ? row.mood : null,
    medTaken: Boolean(row.med_taken),
    medTime: typeof row.med_time === "string" ? row.med_time : null,
    weight:
      row.weight !== null && row.weight !== undefined
        ? Number(row.weight)
        : null,
    water:
      row.water !== null && row.water !== undefined ? Number(row.water) : 0,
    sleep:
      row.sleep !== null && row.sleep !== undefined ? Number(row.sleep) : null,
    walk:
      row.walk !== null && row.walk !== undefined ? Number(row.walk) : null,
    caffeine: typeof row.caffeine === "string" ? row.caffeine : null,
    appetite: typeof row.appetite === "string" ? row.appetite : null,
    notes: typeof row.notes === "string" ? row.notes : "",
  };
}

export function mapEpisodeRow(row: Record<string, unknown>): PanicEpisode {
  return {
    id: String(row.id),
    datetime: String(row.datetime),
    intensity: Number(row.intensity),
    duration: Number(row.duration),
    symptoms: parseJsonArray(row.symptoms),
    triggers: parseJsonArray(row.triggers),
    helped: parseJsonArray(row.helped),
    note: typeof row.note === "string" ? row.note : "",
  };
}

export async function ensureUserSettingsRow(userId: string): Promise<void> {
  await ensureSchema();
  const db = getDbClient();
  await db.execute({
    sql: `INSERT OR IGNORE INTO settings (user_id) VALUES (?)`,
    args: [userId],
  });
}

export async function fetchUserState(userId: string): Promise<AppState> {
  await ensureUserSettingsRow(userId);
  const db = getDbClient();

  const [settingsRes, dailyRes, episodesRes] = await db.batch(
    [
      {
        sql: "SELECT * FROM settings WHERE user_id = ?",
        args: [userId],
      },
      {
        sql: "SELECT * FROM daily_logs WHERE user_id = ? ORDER BY date ASC",
        args: [userId],
      },
      {
        sql: "SELECT * FROM panic_episodes WHERE user_id = ? ORDER BY datetime DESC",
        args: [userId],
      },
    ],
    "read"
  );

  const settings = mapSettingsRow(
    settingsRes.rows[0] as Record<string, unknown> | undefined
  );
  const daily: Record<string, DailyEntry> = {};
  for (const row of dailyRes.rows) {
    const mapped = mapDailyRow(row as Record<string, unknown>);
    daily[mapped.date] = mapped;
  }

  const episodes = episodesRes.rows.map((row) =>
    mapEpisodeRow(row as Record<string, unknown>)
  );

  return { settings, daily, episodes };
}
