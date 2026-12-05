import { NextResponse } from "next/server";
import { tokenOk, resolveHold } from "@/lib/tv-reconfirm";

export const dynamic = "force-dynamic";

// Form POST from the choice page. Token-checked; the choice is applied once.
export async function POST(req: Request) {
  const form = await req.formData();
  const id = String(form.get("id") ?? "");
  const t = String(form.get("t") ?? "");
  const choice = form.get("choice") === "new" ? "new" : "refund";
  const back = (q: string) => NextResponse.redirect(new URL(`/tv-choice/${id}?t=${encodeURIComponent(t)}&${q}`, req.url), 303);
  if (!/^[0-9a-f-]{36}$/i.test(id) || !tokenOk(id, t)) return back("error=link");
  const result = await resolveHold(id, choice);
  if (result === "refund_failed") return back("error=refund");
  if (result === "not_held") return back("error=closed");
  return back(`done=${choice}`);
}
