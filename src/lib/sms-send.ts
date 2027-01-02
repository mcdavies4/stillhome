// Termii is the only live provider. The API route checks credentials before debiting a wallet.
export type SendResult = { state: "sent" | "failed" | "unknown"; ref?: string };

export async function sendChunk(to: string[], from: string, sms: string, unicode: boolean): Promise<SendResult> {
  const base = process.env.TERMII_BASE_URL?.trim();
  const apiKey = process.env.TERMII_API_KEY?.trim();
  if (process.env.SMS_PROVIDER !== "termii" || !base || !apiKey) return { state: "failed" };

  try {
    const res = await fetch(`${base.replace(/\/$/, "")}/api/sms/send/bulk`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(12000),
      body: JSON.stringify({ api_key: apiKey, to, from, sms, type: unicode ? "unicode" : "plain", channel: "dnd" }),
    });
    const j: any = await res.json().catch(() => null);
    if (res.ok && j?.message_id) return { state: "sent", ref: String(j.message_id) };
    return { state: res.status >= 400 && res.status < 500 ? "failed" : "unknown" };
  } catch {
    return { state: "unknown" };
  }
}
