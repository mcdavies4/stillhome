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
    <main className="mx-auto max-w-xl px-5 pt-10 pb-28 sm:pt-16">
      <p className="text-sm font-semibold text-haze">Nolgic</p>
      <h1 className="mt-1 font-display text-3xl font-bold leading-tight tracking-tight">DStv renewal</h1>
      {body}
    </main>
  );

  if (!tokenOk(id, t)) {
    return shell(<p className="mt-4 text-lg leading-relaxed text-haze">This link isn't valid. Check the email you received, or contact nolgichq@gmail.com.</p>);
  }
  if (sp.done === "refund") {
    return shell(<p className="mt-4 text-lg leading-relaxed text-haze">Your refund is on its way. You'll get an email confirmation.</p>);
  }
  if (sp.done === "new") {
    return shell(<p className="mt-4 text-lg leading-relaxed text-haze">We've refunded your payment. You can place a new order at the new amount from the homepage.</p>);
  }
  if (sp.error) {
    return shell(
      <p className="mt-4 text-lg leading-relaxed text-haze">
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
    return shell(<p className="mt-4 text-lg leading-relaxed text-haze">This renewal is no longer waiting for a choice.</p>);
  }

  const last4 = String(order.identifier ?? "").slice(-4);
  return shell(
    <>
      <p className="mt-4 text-lg leading-relaxed text-haze">
        Your decoder ending in {last4} changed its balance while you were paying, so we haven't bought the renewal.
      </p>
      <p className="mt-4 text-lg leading-relaxed text-haze">
        You paid <strong>{naira(hold.quoted)}</strong>. It now shows <strong>{naira(hold.current)}</strong>.
      </p>
      <p className="mt-4 text-lg leading-relaxed text-haze">Choose one within {HOLD_HOURS} hours. If you don't choose, we'll refund you in full.</p>
      <form method="POST" action="/api/tv-choice" className="mt-6 grid gap-3">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="t" value={t} />
        <button name="choice" value="refund" className="h-14 rounded-2xl border border-line bg-sunk px-5 font-display font-bold text-paper hover:bg-panel">
          Refund me in full ({naira(hold.quoted)})
        </button>
        <button name="choice" value="new" className="h-14 rounded-2xl bg-cta px-5 font-display font-bold text-oncta hover:brightness-105">
          Refund me and order again at {naira(hold.current)}
        </button>
      </form>
    </>
  );
}
