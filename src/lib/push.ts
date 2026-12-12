// Expo push notifications for the Nolgic app. Tokens are saved when a customer allows notifications.
// Sends go through Expo's push service. Each device token is checked before use.
import { supabaseAdmin } from "@/lib/supabase";

const EXPO_PUSH = "https://exp.host/--/api/v2/push/send";
const EXPO_TOKEN_RE = /^(ExponentPushToken|ExpoPushToken)\[[^\]]+\]$/;

export async function saveDevice(token: string, email: string | null, platform: string): Promise<boolean> {
  if (!EXPO_TOKEN_RE.test(token)) return false;
  const { error } = await supabaseAdmin()
    .from("push_devices")
    .upsert({ token, email: email ? email.trim().toLowerCase() : null, platform, last_seen_at: new Date().toISOString() }, { onConflict: "token" });
  return !error;
}

/** Sends one notification to every device saved for these emails. Returns how many were accepted. */
export async function pushToEmails(emails: string[], title: string, body: string, data: Record<string, unknown> = {}): Promise<number> {
  const list = emails.map((e) => e.trim().toLowerCase()).filter(Boolean);
  if (list.length === 0) return 0;
  const { data: rows } = await supabaseAdmin().from("push_devices").select("token").in("email", list);
  const tokens = (rows ?? []).map((r: { token: string }) => r.token);
  let accepted = 0;
  for (let i = 0; i < tokens.length; i += 100) {
    const chunk = tokens.slice(i, i + 100).map((to) => ({ to, title, body, sound: "default", data }));
    const res = await fetch(EXPO_PUSH, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(chunk) });
    if (res.ok) {
      const j = await res.json().catch(() => null);
      accepted += Array.isArray(j?.data) ? j.data.filter((t: { status?: string }) => t.status === "ok").length : chunk.length;
    }
  }
  return accepted;
}
