import { NextRequest, NextResponse } from "next/server";
import {
  buildSessionCookieOptions,
  createSession,
  isHttpsRequest,
  normalizeEmail,
  verifyPassword,
} from "@/lib/auth";
import { ensureSchema, fetchUserState, getDbClient } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    await ensureSchema();
    const body = (await req.json()) as Record<string, unknown>;
    const email =
      typeof body.email === "string" ? normalizeEmail(body.email) : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    const db = getDbClient();
    const resUser = await db.execute({
      sql: "SELECT id, name, email, password_hash FROM users WHERE email = ? LIMIT 1",
      args: [email],
    });

    const row = resUser.rows[0] as Record<string, unknown> | undefined;
    if (!row || !verifyPassword(password, String(row.password_hash))) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const user = {
      id: String(row.id),
      name: String(row.name),
      email: String(row.email),
    };

    const { token, expiresAt } = await createSession(user.id);
    const state = await fetchUserState(user.id);
    const secure = await isHttpsRequest();

    const res = NextResponse.json({ user, state });
    res.cookies.set({
      ...buildSessionCookieOptions(expiresAt, secure),
      value: token,
    });
    return res;
  } catch (err) {
    console.error("POST /api/auth/login error:", err);
    return NextResponse.json(
      { error: "Failed to sign in." },
      { status: 500 }
    );
  }
}
