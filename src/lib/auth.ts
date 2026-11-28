import crypto from "node:crypto";
import { cookies, headers } from "next/headers";
import { ensureSchema, getDbClient } from "@/lib/db";
import type { AuthUser } from "@/lib/types";

export const SESSION_COOKIE_NAME = "shantitrack_session";
const SESSION_TTL_DAYS = 30;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, "hex");
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function createSession(userId: string): Promise<{
  token: string;
  expiresAt: Date;
}> {
  await ensureSchema();
  const db = getDbClient();
  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(
    Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000
  );

  await db.execute({
    sql: `INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)`,
    args: [token, userId, expiresAt.toISOString()],
  });

  return { token, expiresAt };
}

export async function deleteSessionByToken(token: string): Promise<void> {
  if (!token) return;
  await ensureSchema();
  const db = getDbClient();
  await db.execute({
    sql: "DELETE FROM sessions WHERE token = ?",
    args: [token],
  });
}

export async function getSessionUser(): Promise<AuthUser | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!token) return null;

    await ensureSchema();
    const db = getDbClient();
    const res = await db.execute({
      sql: `SELECT u.id, u.name, u.email, s.expires_at
            FROM sessions s
            INNER JOIN users u ON u.id = s.user_id
            WHERE s.token = ?
            LIMIT 1`,
      args: [token],
    });

    const row = res.rows[0] as Record<string, unknown> | undefined;
    if (!row) return null;

    const expiresAt = new Date(String(row.expires_at));
    if (Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() <= Date.now()) {
      await deleteSessionByToken(token);
      return null;
    }

    return {
      id: String(row.id),
      name: String(row.name),
      email: String(row.email),
    };
  } catch (err) {
    console.error("getSessionUser error:", err);
    return null;
  }
}

export async function isHttpsRequest(): Promise<boolean> {
  if (process.env.VERCEL === "1" || process.env.VERCEL_ENV) {
    return true;
  }
  try {
    const hdrs = await headers();
    const proto = hdrs.get("x-forwarded-proto");
    return proto === "https";
  } catch {
    return false;
  }
}

export function buildSessionCookieOptions(expiresAt: Date, secure = false) {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    sameSite: "lax" as const,
    secure,
    path: "/",
    expires: expiresAt,
  };
}
