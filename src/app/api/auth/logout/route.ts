import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  deleteSessionByToken,
  isHttpsRequest,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (token) {
      await deleteSessionByToken(token);
    }
    const secure = await isHttpsRequest();
    const res = NextResponse.json({ ok: true });
    res.cookies.set({
      name: SESSION_COOKIE_NAME,
      value: "",
      httpOnly: true,
      sameSite: "lax",
      secure,
      path: "/",
      maxAge: 0,
    });
    return res;
  } catch (err) {
    console.error("POST /api/auth/logout error:", err);
    return NextResponse.json(
      { error: "Failed to log out" },
      { status: 500 }
    );
  }
}
