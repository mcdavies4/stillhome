// Pictures an admin adds to an email, above and below the message.
// Only links to our own email-images bucket are accepted, so a request cannot point an email at any other image.

export type EmailImage = { url: string; link?: string };
export type EmailImages = { above?: EmailImage; below?: EmailImage };

const esc = (s: string) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string));

const bucketPrefix = () =>
  `${(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "")}/storage/v1/object/public/email-images/`;

const okUrl = (u: unknown): u is string => typeof u === "string" && u.startsWith(bucketPrefix());
const okLink = (u: unknown): u is string => typeof u === "string" && /^https:\/\/[^\s"<>]+$/.test(u);

/** Keeps only valid images; anything else is dropped. */
export function cleanImages(raw: unknown): EmailImages {
  const r = (raw ?? {}) as Record<string, any>;
  const pick = (x: any): EmailImage | undefined =>
    x && okUrl(x.url) ? { url: x.url, link: okLink(x.link) ? x.link : undefined } : undefined;
  return { above: pick(r.above), below: pick(r.below) };
}

/** One picture, centred, optionally clickable. Full width up to 560px. */
export function imageHtml(img?: EmailImage): string {
  if (!img) return "";
  const pic = `<img src="${esc(img.url)}" alt="" width="560" style="display:block;width:100%;max-width:560px;height:auto;border:0;outline:none;margin:0 auto">`;
  const inner = img.link ? `<a href="${esc(img.link)}" style="text-decoration:none">${pic}</a>` : pic;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px"><tr><td align="center">${inner}</td></tr></table>`;
}
