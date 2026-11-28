import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  buildSessionCookieOptions,
  createSession,
  hashPassword,
  isHttpsRequest,
  normalizeEmail,
} from "@/lib/auth";
import { ensureSchema, fetchUserState, getDbClient } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    await ensureSchema();
    const body = (await req.json()) as Record<string, unknown>;
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email =
      typeof body.email === "string" ? normalizeEmail(body.email) : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (name.length < 2 || name.length > 60) {
      return NextResponse.json(
        { error: "Please enter your name (2–60 characters)." },
        { status: 400 }
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters." },
        { status: 400 }
      );
    }

    const db = getDbClient();
    const existing = await db.execute({
      sql: "SELECT id FROM users WHERE email = ? LIMIT 1",
      args: [email],
    });

    if (existing.rows.length > 0) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const userId = `usr_${crypto.randomUUID()}`;
    const passwordHash = hashPassword(password);

    await db.batch(
      [
        {
          sql: `INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)`,
          args: [userId, name, email, passwordHash],
        },
        {
          sql: `INSERT OR IGNORE INTO settings (user_id) VALUES (?)`,
          args: [userId],
        },
      ],
      "write"
    );

    const { token, expiresAt } = await createSession(userId);
    const state = await fetchUserState(userId);
    const secure = await isHttpsRequest();

    const res = NextResponse.json(
      {
        user: { id: userId, name, email },
        state,
      },
      { status: 201 }
    );
    res.cookies.set({
      ...buildSessionCookieOptions(expiresAt, secure),
      value: token,
    });
    return res;
  } catch (err) {
    console.error("POST /api/auth/register error:", err);
    return NextResponse.json(
      { error: "Failed to create account." },
      { status: 500 }
    );
  }
}
