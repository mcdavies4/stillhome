// One small sender for the customer emails added after launch (order lookup, top-up reminders).
// Same Resend setup as the follow-up email. Never throws; returns false when it could not send.

export const esc = (s: string) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string));
export const naira = (n: number | string) => `₦${Math.round(Number(n)).toLocaleString("en-NG")}`;
export const appUrl = () => (process.env.NEXT_PUBLIC_APP_URL ?? "https://www.nolgic.com").replace(/\/$/, "");

export type Mail = { subject: string; html: string; text: string };

export async function sendMail(to: string, m: Mail): Promise<boolean> {
  if (!process.env.RESEND_API_KEY) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.RESEND_API_KEY}` },
      body: JSON.stringify({
        from: process.env.RESEND_FROM ?? process.env.EMAIL_FROM ?? "Nolgic <noreply@mail.nolgic.com>",
        reply_to: process.env.SUPPORT_EMAIL ?? "nolgichq@gmail.com",
        to, subject: m.subject, html: m.html, text: m.text,
      }),
    });
    if (!res.ok) { console.error("[mailer] send failed", res.status, (await res.text()).slice(0, 300)); return false; }
    return true;
  } catch (e) { console.error("[mailer] send error", e); return false; }
}

/** Brand shell for every customer email: navy header with the Nolgic logo, amber rule, cream page, quiet footer.
 *  Table-based so it renders in Gmail, Outlook and Apple Mail. The logo is a hosted PNG (email clients block inline SVG). */
export const emailLogoUrl = () => `${appUrl()}/email/nolgic-logo.png`;

export function shell(opts: { title: string; bodyHtml: string; footerHtml?: string }) {
  const ink = "#12151e", muted = "#5a6180", navy = "#0B1026", cream = "#F5F2E9", amber = "#FFB627";
  return `<!doctype html><html><body style="margin:0;padding:0;background:${cream}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${cream};padding:28px 12px">
  <tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:20px;overflow:hidden;font-family:system-ui,Helvetica,Arial,sans-serif">
      <tr><td align="center" bgcolor="${navy}" style="background:${navy};padding:30px 24px 26px">
        <img src="${emailLogoUrl()}" width="260" alt="Nolgic" style="display:block;width:260px;max-width:100%;height:auto;border:0;outline:none">
      </td></tr>
      <tr><td bgcolor="${amber}" style="background:${amber};height:4px;line-height:4px;font-size:0">&nbsp;</td></tr>
      <tr><td style="padding:34px 36px 30px;color:${ink};font-size:16px;line-height:1.6">
        <h1 style="margin:0 0 14px;font-size:24px;line-height:1.25;font-weight:800;color:${ink}">${esc(opts.title)}</h1>
        ${opts.bodyHtml}
      </td></tr>
      <tr><td bgcolor="${cream}" style="background:${cream};padding:22px 36px;color:${muted};font-size:12px;line-height:1.6">
        <p style="margin:0">The 36th Solutions Ltd, trading as Nolgic. Pay bills in naira, from anywhere.${opts.footerHtml ? "<br>" + opts.footerHtml : ""}</p>
        <p style="margin:8px 0 0"><a href="${appUrl()}" style="color:${muted}">nolgic.com</a></p>
      </td></tr>
    </table>
  </td></tr>
</table></body></html>`;
}

/** Amber call-to-action button, matching the site's buttons. */
export const button = (href: string, label: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0"><tr><td bgcolor="#FFB627" style="background:#FFB627;border-radius:999px"><a href="${esc(href)}" style="display:inline-block;padding:14px 28px;color:#0B1026;text-decoration:none;font-weight:800;font-size:16px;border-radius:999px">${esc(label)}</a></td></tr></table>`;
