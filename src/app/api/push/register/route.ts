// POST /api/push/register  Body: { token: "ExponentPushToken[...]", email?: string, platform?: "android" | "ios" }
// Saves the device so the server can send it a notification. Public, but a bad token is refused.
import { NextResponse } from "next/server";
import { saveDevice } from "@/lib/push";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as null | { token?: string; email?: string; platform?: string };
  if (!b?.token) return NextResponse.json({ error: "Missing token" }, { status: 400 });
  const ok = await saveDevice(b.token, b.email ?? null, b.platform === "ios" ? "ios" : "android");
  return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Not a push token" }, { status: 400 });
}
