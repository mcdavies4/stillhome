// src/lib/receipt-ngn.ts
// Receipt email for ₦-paid orders. Separate from the existing sendReceiptEmail
// (which prices things in £) so a naira order never shows "£0.00".
// Never throws into the payment pipeline's happy path: failures are logged.

import { esc, shell, button } from "@/lib/mailer";

export async function sendNgnReceiptEmail(
  order: {
    id: string;
    email?: string | null;
    biller_name: string;
    identifier: string;
    customer_name: string | null;
    amount_ngn: number;
    service_fee_local?: number | null;
  },
  token: string | null
): Promise<boolean> {
  if (!order.email || !process.env.RESEND_API_KEY) return false;

  const fee = Number(order.service_fee_local ?? 0);
  const total = Number(order.amount_ngn) + fee;
  const n = (v: number) => `₦${Number(v).toLocaleString("en-NG")}`;
  const ref = order.id.slice(0, 8); // the same order number the order page shows
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "https://www.nolgic.com";
  // Exam PINs (JAMB / WAEC) are labelled as a PIN and link to the exam order page, not the meter-token page.
  const isExam = /\b(JAMB|WAEC|NECO|NABTEB)\b/i.test(order.biller_name);

  const rows = [
    ["Item", esc(order.biller_name)],
    [isExam ? "Details" : "Account / meter", esc(order.identifier)],
    ...(order.customer_name ? [["Name", esc(order.customer_name)]] : []),
    ["Amount", n(order.amount_ngn)],
    ...(fee > 0 ? [["Service fee", n(fee)]] : []),
    ["Total paid", `<b>${n(total)}</b>`],
  ] as const;
  const rowHtml = rows.map(([k, v]) => `<tr><td style="padding:9px 0;color:#5a6180;border-bottom:1px solid #eceef5">${k}</td><td style="padding:9px 0;text-align:right;border-bottom:1px solid #eceef5">${v}</td></tr>`).join("");
  const html = shell({
    title: isExam ? "Your exam PIN is ready" : "Payment successful",
    bodyHtml: `<p style="margin:0 0 18px;color:#5a6180">Order number ${ref}</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:15px">${rowHtml}</table>
      ${token ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:22px 0"><tr><td bgcolor="#FFF6DC" style="background:#FFF6DC;border:1px solid #FFB627;border-radius:16px;padding:18px 20px">
        <div style="font-size:12px;color:#8a5a00;letter-spacing:.12em;font-weight:700">${isExam ? "YOUR PIN" : "METER TOKEN"}</div>
        <div style="font-size:22px;font-family:Menlo,Consolas,'Courier New',monospace;letter-spacing:.08em;margin-top:6px;color:#0B1026">${esc(token)}</div>
      </td></tr></table>` : ""}
      ${button(`${appUrl}/${isExam ? "exams" : "order"}/${order.id}`, "View your order")}`,
    footerHtml: "Nolgic sells prepaid digital products. Questions: nolgichq@gmail.com",
  });

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.RESEND_API_KEY}` },
      body: JSON.stringify({
        from: process.env.RESEND_FROM ?? "Nolgic <noreply@mail.nolgic.com>",
        to: order.email,
        subject: `Nolgic receipt — ${order.biller_name} ${n(order.amount_ngn)}`,
        html,
      }),
    });
    if (!res.ok) { console.error("[receipt-ngn] send failed", res.status, await res.text()); return false; }
    return true;
  } catch (e) {
    console.error("[receipt-ngn] send failed", e);
    return false;
  }
}
