import { NextResponse } from "next/server";
import { readSession, sameOrigin } from "@/lib/account";
import { UUID_RE } from "@/lib/security";
import { acceptInvite, changeLink, inviteDependant, listLinks, transferToDependant } from "@/lib/family";
import { amountOk, capOk, normEmail } from "@/lib/family-rules";

export const dynamic = "force-dynamic";

// Family wallet for the signed-in customer.
//   { action: "invite", email, cap }            sponsor invites a dependant (emails them a link)
//   { action: "accept", token }                 dependant accepts (must be signed in as the invited email)
//   { action: "pause" | "resume" | "remove", id }  sponsor changes a link
//   { action: "cap", id, cap }                  sponsor changes the monthly limit
//   { action: "transfer", id, amount }          sponsor sends money to a dependant's wallet
export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Bad request" }, { status: 403 });
  const email = readSession(req.headers.get("cookie"));
  if (!email) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  let b: any; try { b = await req.json(); } catch { return NextResponse.json({ error: "Bad request" }, { status: 400 }); }

  const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
  try {
    switch (b?.action) {
      case "invite": {
        const dep = normEmail(b.email);
        if (!dep) return fail("Enter a valid email address.");
        if (dep === email) return fail("You can't add yourself.");
        if (!capOk(b.cap)) return fail("Set a monthly limit between ₦1 and ₦5,000,000.");
        const r = await inviteDependant(email, dep, b.cap);
        if (r === "already") return fail("That person is already on your family wallet, or has a pending invite.");
        if (r === "limit") return fail("You can have up to 5 family members. Remove one first.");
        return NextResponse.json({ ok: true, links: await listLinks(email) });
      }
      case "accept": {
        if (typeof b.token !== "string" || b.token.length < 20 || b.token.length > 100) return fail("This invite link isn't valid.");
        const ok = await acceptInvite(email, b.token);
        if (!ok) return fail("This invite has expired, was already used, or was sent to a different email. Ask the sender to invite you again.", 404);
        return NextResponse.json({ ok: true, links: await listLinks(email) });
      }
      case "pause": case "resume": case "remove": {
        if (typeof b.id !== "string" || !UUID_RE.test(b.id)) return fail("Bad request");
        const r = await changeLink(email, b.id, b.action);
        if (r === "not_found") return fail("Not found.", 404);
        if (r === "not_allowed") return fail("That can't be changed right now.");
        return NextResponse.json({ ok: true, links: await listLinks(email) });
      }
      case "cap": {
        if (typeof b.id !== "string" || !UUID_RE.test(b.id)) return fail("Bad request");
        if (!capOk(b.cap)) return fail("Set a monthly limit between ₦1 and ₦5,000,000.");
        const r = await changeLink(email, b.id, "cap", b.cap);
        if (r === "not_found") return fail("Not found.", 404);
        if (r === "not_allowed") return fail("That can't be changed right now.");
        return NextResponse.json({ ok: true, links: await listLinks(email) });
      }
      case "transfer": {
        if (typeof b.id !== "string" || !UUID_RE.test(b.id)) return fail("Bad request");
        if (!amountOk(b.amount)) return fail("Enter an amount between ₦100 and ₦1,000,000.");
        const r = await transferToDependant(email, b.id, b.amount);
        if (r.result === "not_found") return fail("This family member isn't active, so you can't send to them.", 404);
        if (r.result !== "ok") return fail(r.message, 409);
        return NextResponse.json({ ok: true, message: r.message, links: r.links });
      }
    }
  } catch (e) {
    console.error("[account/family]", (e as any)?.message ?? e);
    return fail("Something went wrong. Try again.", 500);
  }
  return fail("Bad request");
}
