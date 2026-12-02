import { NextResponse } from "next/server";

// Short link for the bill bot: nolgic.com/pay goes straight to the guided bot at /bot.
export const dynamic = "force-static";

export function GET(req: Request) {
  return NextResponse.redirect(new URL("/bot", req.url), 308);
}
