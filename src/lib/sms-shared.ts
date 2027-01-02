export const SMS_MAX = 500;

export function cleanNumbers(text: string): string[] {
  const out = new Set<string>();
  for (const raw of text.split(/[\n,;\t]+/)) {
    let n = raw.replace(/[\s()+-]/g, "");
    if (/^0[789][01]\d{8}$/.test(n)) n = "234" + n.slice(1);
    if (/^234[789][01]\d{8}$/.test(n)) out.add(n);
  }
  return Array.from(out);
}

const GSM = /^[A-Za-z0-9 \r\n@£$¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ!"#¤%&'()*+,\-./:;<=>?¡ÄÖÑÜ§¿äöñüà^{}\\[~\]|€]*$/;

export function smsParts(msg: string) {
  const unicode = !GSM.test(msg);
  const len = unicode ? msg.length : msg.length + (msg.match(/[\^{}\\[~\]|€]/g)?.length ?? 0);
  const [one, many] = unicode ? [70, 67] : [160, 153];
  return { unicode, parts: len <= one ? 1 : Math.ceil(len / many) };
}

export const BLOCKED = /\b(otp|pin|bvn|nin|password|cvv)\b/i;
