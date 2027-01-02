import { NextResponse } from "next/server";
import { adminGate } from "@/lib/admin-auth";
import { supabaseAdmin } from "@/lib/supabase";
import { UUID_RE } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const denied = await adminGate(req);
  if (denied) return denied;
  const db = supabaseAdmin();
  const [s, b] = await Promise.all([
    db.from("sms_senders").select("*").order("created_at", { ascending: false }).limit(100),
    db.from("sms_batches").select("id,email,sender,message,total_ngn,refunded_ngn,sent,failed,unknown,status").order("created_at", { ascending: false }).limit(50),
  ]);
  if (s.error || b.error) return NextResponse.json({ error: "Could not load SMS records." }, { status: 500 });
  return NextResponse.json({ senders: s.data ?? [], batches: b.data ?? [] });
}

export async function POST(req: Request) {
  const denied = await adminGate(req);
  if (denied) return denied;
  const body = await req.json().catch(() => null);
  const id = String(body?.id ?? "");
  const status = String(body?.status ?? "");
  if (!UUID_RE.test(id) || !["approved", "rejected"].includes(status)) {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  const { error } = await supabaseAdmin().from("sms_senders").update({ status }).eq("id", id);
  if (error) return NextResponse.json({ error: "Could not update sender." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
