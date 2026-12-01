// Family wallet: database operations and invite emails. The rules are in family-rules.ts.
import { supabaseAdmin } from "@/lib/supabase";
import { appUrl, button, esc, naira, sendMail, shell } from "@/lib/mailer";
import {
  INVITE_DAYS, MAX_LINKS_PER_SPONSOR, capOk, hashInviteToken, newInviteToken, nextStatus, transferMessage, watMonthStart,
  type LinkStatus, type TransferResult,
} from "@/lib/family-rules";

export type FamilyLink = {
  id: string;
  sponsorEmail: string;
  dependantEmail: string;
  status: LinkStatus;
  monthlyCapNgn: number;
  sentThisMonthNgn: number;
  role: "sponsor" | "dependant";
};

export function inviteMail(sponsorEmail: string, cap: number, link: string) {
  const who = esc(sponsorEmail);
  return {
    subject: `${sponsorEmail} invited you to their Nolgic family wallet`,
    html: shell({
      title: "You've been added to a family wallet",
      bodyHtml: `<p>${who} wants to send you money in your Nolgic wallet, so you can pay your own bills.</p>
        <p>They can send up to <strong>${esc(naira(cap))}</strong> to you each month. Money goes into your wallet and never leaves Nolgic.</p>
        <p>${button(link, "Accept the invite")}</p>
        <p style="color:#666;font-size:13px">This invite expires in ${INVITE_DAYS} days. If you don't know ${who}, ignore this email.</p>`,
      footerHtml: "Reply to this email if anything looks wrong.",
    }),
    text: `${sponsorEmail} invited you to their Nolgic family wallet. They can send up to ${naira(cap)} a month. Accept: ${link}\nThe invite expires in ${INVITE_DAYS} days. If you don't know them, ignore this email.`,
  };
}

type Row = { id: string; sponsor_email: string; dependant_email: string; status: LinkStatus; monthly_cap_ngn: number };

export async function listLinks(email: string, now = Date.now()): Promise<FamilyLink[]> {
  const db = supabaseAdmin();
  const { data, error } = await db.from("family_links").select("id,sponsor_email,dependant_email,status,monthly_cap_ngn")
    .or(`sponsor_email.eq.${email},dependant_email.eq.${email}`).neq("status", "removed");
  if (error) throw new Error(`Could not load family wallet: ${error.message}`);
  const rows = (data ?? []) as Row[];
  const ids = rows.map((r) => r.id);
  const sent = new Map<string, number>();
  if (ids.length) {
    const { data: t } = await db.from("family_transfers").select("link_id,amount_ngn,created_at").in("link_id", ids).gte("created_at", watMonthStart(now).toISOString());
    for (const x of (t ?? []) as any[]) sent.set(x.link_id, (sent.get(x.link_id) ?? 0) + Number(x.amount_ngn));
  }
  return rows.map((r) => ({
    id: r.id, sponsorEmail: r.sponsor_email, dependantEmail: r.dependant_email, status: r.status,
    monthlyCapNgn: r.monthly_cap_ngn, sentThisMonthNgn: sent.get(r.id) ?? 0,
    role: r.sponsor_email === email ? "sponsor" : "dependant",
  }));
}

export async function inviteDependant(sponsor: string, dependant: string, cap: number, now = Date.now()): Promise<"sent" | "already" | "limit"> {
  const db = supabaseAdmin();
  const { count } = await db.from("family_links").select("id", { count: "exact", head: true }).eq("sponsor_email", sponsor).neq("status", "removed");
  if ((count ?? 0) >= MAX_LINKS_PER_SPONSOR) return "limit";
  const token = newInviteToken();
  const { error } = await db.from("family_links").insert({
    sponsor_email: sponsor, dependant_email: dependant, status: "invited", monthly_cap_ngn: cap,
    invite_hash: hashInviteToken(token), invite_expires_at: new Date(now + INVITE_DAYS * 86400_000).toISOString(),
  });
  if (error?.code === "23505") return "already";
  if (error) throw new Error(`Could not invite: ${error.message}`);
  const link = `${appUrl()}/account?family_invite=${token}`;
  if (!(await sendMail(dependant, inviteMail(sponsor, cap, link)))) console.error("[family] invite email not sent");
  return "sent";
}

export async function acceptInvite(dependant: string, token: string, now = Date.now()): Promise<boolean> {
  const { data, error } = await supabaseAdmin().from("family_links")
    .update({ status: "active", accepted_at: new Date(now).toISOString(), invite_hash: null })
    .eq("invite_hash", hashInviteToken(token)).eq("dependant_email", dependant).eq("status", "invited")
    .gt("invite_expires_at", new Date(now).toISOString()).select("id");
  if (error) throw new Error(`Could not accept invite: ${error.message}`);
  return (data ?? []).length === 1;
}

export async function changeLink(sponsor: string, id: string, action: "pause" | "resume" | "remove" | "cap", cap?: number): Promise<"ok" | "not_allowed" | "not_found"> {
  const db = supabaseAdmin();
  const { data } = await db.from("family_links").select("status").eq("id", id).eq("sponsor_email", sponsor).maybeSingle();
  if (!data) return "not_found";
  if (action === "cap") {
    if (!capOk(cap) || data.status === "removed") return "not_allowed";
    const { error } = await db.from("family_links").update({ monthly_cap_ngn: cap }).eq("id", id);
    if (error) throw new Error(`Could not change limit: ${error.message}`);
    return "ok";
  }
  const next = nextStatus(data.status as LinkStatus, action);
  if (!next) return "not_allowed";
  const { error } = await db.from("family_links").update({ status: next }).eq("id", id);
  if (error) throw new Error(`Could not update: ${error.message}`);
  return "ok";
}

export async function transferToDependant(sponsor: string, id: string, amount: number, now = Date.now()): Promise<{ result: TransferResult | "not_found"; message: string; links: FamilyLink[] }> {
  const db = supabaseAdmin();
  const { data: link } = await db.from("family_links").select("id,dependant_email,status,monthly_cap_ngn")
    .eq("id", id).eq("sponsor_email", sponsor).maybeSingle();
  if (!link || link.status !== "active") return { result: "not_found", message: "", links: [] };
  const reference = `FAM-${link.id}-${now}`;
  const { data, error } = await db.rpc("family_transfer", {
    p_link_id: link.id, p_sponsor: sponsor, p_dependant: link.dependant_email, p_amount: amount, p_reference: reference,
    p_cap: link.monthly_cap_ngn, p_month_start: watMonthStart(now).toISOString(), p_note: `family transfer to ${link.dependant_email}`,
  });
  if (error) throw new Error(`Could not transfer: ${error.message}`);
  const links = await listLinks(sponsor, now);
  const sentThisMonth = links.find((l) => l.id === id)?.sentThisMonthNgn ?? 0;
  const result = data as TransferResult;
  return { result, message: transferMessage(result, Number(link.monthly_cap_ngn), sentThisMonth, naira), links };
}
