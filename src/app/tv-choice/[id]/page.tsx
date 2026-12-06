import { supabaseAdmin } from "@/lib/supabase";
import { tokenOk, parseHold, HOLD_HOURS } from "@/lib/tv-reconfirm";

export const dynamic = "force-dynamic";

const naira = (n: number) => `₦${Math.round(n).toLocaleString("en-NG")}`;

export default async function TvChoicePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ t?: string; done?: string; error?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const t = sp.t ?? "";
  const shell = (body: React.ReactNode) => (
    <main style={{ maxWidth: 520, margin: "48px auto", padding: "0 20px", fontFamily: "system-ui, sans-serif", lineHeight: 1.5 }}>
      <h1 style={{ fontSize: 24 }}>DStv renewal</h1>
      {body}
    </main>
  );

  if (!tokenOk(id, t)) {
    return shell(<p>This link isn't valid. Check the email you received, or contact nolgichq@gmail.com.</p>);
  }
  if (sp.done === "refund") {
    return shell(<p>Your refund is on its way. You'll get an email confirmation.</p>);
  }
  if (sp.done === "new") {
    return shell(<p>We've refunded your payment. You can place a new order at the new amount from the homepage.</p>);
  }
  if (sp.error) {
    return shell(
      <p>
        {sp.error === "refund"
          ? "We couldn't refund this yet. Our team has been alerted and will contact you."
          : "This choice has already been handled, or the time to choose has passed."}
      </p>
    );
  }

  const { data: order } = await supabaseAdmin()
    .from("orders")
    .select("id,status,error,amount_ngn,biller_name,identifier")
    .eq("id", id)
    .maybeSingle();
  const hold = parseHold(order?.error);
  if (!order || order.status !== "awaiting_customer" || !hold) {
    return shell(<p>This renewal is no longer waiting for a choice.</p>);
  }

  const last4 = String(order.identifier ?? "").slice(-4);
  return shell(
    <>
      <p>
        Your decoder ending in {last4} changed its balance while you were paying, so we haven't bought the renewal.
      </p>
      <p>
        You paid <strong>{naira(hold.quoted)}</strong>. It now shows <strong>{naira(hold.current)}</strong>.
      </p>
      <p>Choose one within {HOLD_HOURS} hours. If you don't choose, we'll refund you in full.</p>
      <form method="POST" action="/api/tv-choice" style={{ display: "grid", gap: 12, marginTop: 24 }}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="t" value={t} />
        <button name="choice" value="refund" style={{ padding: 14, fontSize: 16, cursor: "pointer" }}>
          Refund me in full ({naira(hold.quoted)})
        </button>
        <button name="choice" value="new" style={{ padding: 14, fontSize: 16, cursor: "pointer" }}>
          Refund me and order again at {naira(hold.current)}
        </button>
      </form>
    </>
  );
}
