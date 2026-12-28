// Receipt emails to the payer via Resend.
// Best-effort: never blocks or fails the payment pipeline.
import { esc, shell, button } from "@/lib/mailer";

type OrderForEmail = {
  id: string;
  email: string;
  biller_name: string;
  identifier: string;
  identifier_label: string;
  customer_name?: string | null;
  amount_ngn: number;
  amount_gbp_pence: number;
  flw_token?: string | null;
};

export async function sendReceiptEmail(o: OrderForEmail, opts?: { tokenFollowUp?: boolean }) {
  const key = process.env.RESEND_API_KEY;
  if (!key || !o.email) return;

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "";
  const orderUrl = `${appUrl}/order/${o.id}`;
  const ngn = `₦${Number(o.amount_ngn).toLocaleString("en-NG")}`;
  const gbp = `£${(o.amount_gbp_pence / 100).toFixed(2)}`;

  const subject = opts?.tokenFollowUp
    ? `Your meter token — ${o.biller_name}`
    : `Delivered ✅ ${o.biller_name} — ${ngn}`;

  const tokenBlock = o.flw_token
    ? `METER TOKEN: ${o.flw_token}\nLoad this on the prepaid meter to restore power.\n\n`
    : `Note: the meter token is still being issued by the provider. It will appear on your order page shortly, and we'll email it to you as soon as it lands.\n\n`;

  const text =
    (opts?.tokenFollowUp
      ? `Good news — the provider has issued the meter token for your payment.\n\n`
      : `Your Nolgic payment was delivered.\n\n`) +
    `Service: ${o.biller_name}\n` +
    `${o.identifier_label}: ${o.identifier}\n` +
    (o.customer_name ? `Account: ${o.customer_name}\n` : ``) +
    `Amount: ${ngn} (charged ${gbp})\n\n` +
    (/(ELECTRIC|DISCO|PREPAID|METER)/i.test(o.biller_name) || o.flw_token ? tokenBlock : ``) +
    `Order page (keep this link): ${orderUrl}\n\n` +
    `Questions? Reply to this email.\n— Nolgic · Designed with love in London`;

  const tokenHtml = o.flw_token
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:22px 0"><tr><td bgcolor="#FFF6DC" style="background:#FFF6DC;border:1px solid #FFB627;border-radius:16px;padding:18px 20px">
        <div style="font-size:12px;color:#8a5a00;letter-spacing:.12em;font-weight:700">METER TOKEN</div>
        <div style="font-size:22px;font-family:Menlo,Consolas,'Courier New',monospace;letter-spacing:.08em;margin-top:6px;color:#0B1026">${esc(o.flw_token)}</div>
        <div style="font-size:14px;color:#5a6180;margin-top:8px">Load this on the prepaid meter to restore power.</div>
      </td></tr></table>`
    : "";
  const html = shell({
    title: opts?.tokenFollowUp ? "Your meter token is ready" : "Payment delivered",
    bodyHtml: `<p style="margin:0 0 16px">${opts?.tokenFollowUp ? "Good news. The provider has issued the meter token for your payment." : "Your Nolgic payment was delivered."}</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:15px">
        <tr><td style="padding:9px 0;color:#5a6180;border-bottom:1px solid #eceef5">Service</td><td style="padding:9px 0;text-align:right;border-bottom:1px solid #eceef5">${esc(o.biller_name)}</td></tr>
        <tr><td style="padding:9px 0;color:#5a6180;border-bottom:1px solid #eceef5">${esc(o.identifier_label)}</td><td style="padding:9px 0;text-align:right;border-bottom:1px solid #eceef5">${esc(o.identifier)}</td></tr>
        ${o.customer_name ? `<tr><td style="padding:9px 0;color:#5a6180;border-bottom:1px solid #eceef5">Account</td><td style="padding:9px 0;text-align:right;border-bottom:1px solid #eceef5">${esc(o.customer_name)}</td></tr>` : ""}
        <tr><td style="padding:9px 0;color:#5a6180">Amount</td><td style="padding:9px 0;text-align:right"><b>${ngn}</b> <span style="color:#5a6180">(charged ${gbp})</span></td></tr>
      </table>
      ${tokenHtml}
      ${button(orderUrl, "View your order")}
      <p style="margin:0;color:#5a6180;font-size:14px">Keep the order link. Questions? Reply to this email.</p>`,
  });

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM ?? "Nolgic <receipts@mail.nolgic.com>",
        to: [o.email],
        reply_to: "nolgichq@gmail.com",
        subject,
        text,
        html,
      }),
    });
    if (!res.ok) console.error(`[email] send failed ${res.status}: ${(await res.text()).slice(0, 300)}`);
  } catch (e) {
    console.error("[email] receipt failed (non-fatal)", e);
  }
}
