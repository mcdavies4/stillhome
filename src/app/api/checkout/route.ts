import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { validateCustomer, checkPurchase, providerForBiller } from "@/lib/bills";
import { quoteGbp, gbp, money } from "@/lib/fx";
import { getCountry, isSupportedCountry, DEFAULT_COUNTRY } from "@/lib/countries";
import { rateLimit } from "@/lib/ratelimit";
import { velocityCheck } from "@/lib/velocity";
import { findRecentPaidDuplicate, duplicateMessage } from "@/lib/dup-guard";
import { alertFounder } from "@/lib/alerts";
import { initializeTransaction, paystackConfigured } from "@/lib/paystack";
import { ngnPayProvider, flwPayConfigured, initializePayment as flwInitialize } from "@/lib/flwpay";
import { paygridConfigured, paygridTransferOn } from "@/lib/paygrid";
import { transferFeeNgn } from "@/lib/paygrid-flag";
import { cap, normaliseEmail, normalisePhone, toInternationalPhone } from "@/lib/security";
import { ngnServiceFee, ngnMaxOrder, feeKindOf } from "@/lib/ngn-fee";
import { paystackCardFee, cardSurchargeOn } from "@/lib/paystack-fee";
import { orderIsTest } from "@/lib/test-mode";
import { walletCovers } from "@/lib/capacity";
import { BACK_SOON_MESSAGE } from "@/lib/back-soon";
import { planFeeWaiver, commitFeeWaiver, cleanRef, newCustomerWaive } from "@/lib/referral";
import { cleanRep, tagRep } from "@/lib/rep";
import { createPendingPlan, recurringEnabled } from "@/lib/recurring";
import { sessionEmail } from "@/lib/account";
import { payOrderFromWallet } from "@/lib/wallet-pay";
import { walletOnly } from "@/lib/wallet-only";
import { verifyWalletPin } from "@/lib/wallet-pin";
import { WalletError, walletBalance } from "@/lib/wallet-ledger";
import { checkNgnControls } from "@/lib/payment-controls";

// Creates the order row + a payment session:
//   - payIn:"ngn" (Nigeria only): hosted checkout in naira (card / bank transfer / USSD) on Paystack,
//     or Flutterwave when NGN_PAY_PROVIDER=flutterwave. Fee = 2% of the amount, min ₦100, max ₦500 (see lib/ngn-fee.ts).
// Re-validates the identifier server-side where the biller supports it —
// airtime/data have no validation (the phone number IS the account).
export async function POST(req: Request) {
  const { ok } = await rateLimit(req, "checkout", 10, 10);
  if (!ok) return NextResponse.json({ error: "Too many attempts — please wait a few minutes." }, { status: 429 });

  const ip =
    (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() ||
    req.headers.get("x-real-ip") ||
    "unknown";

  try {
    const raw = await req.json().catch(() => null);
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }
    // Normalise + length-cap every client-supplied field once, up front.
    const email = normaliseEmail(raw.email);
    if (!email) return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    let recipientWhatsapp: string | null = null;
    if (raw.recipientWhatsapp) {
      recipientWhatsapp = toInternationalPhone(raw.recipientWhatsapp, typeof raw.country === "string" ? raw.country.toUpperCase().slice(0, 2) : "NG");
      if (!recipientWhatsapp) {
        return NextResponse.json({ error: "That mobile number doesn't look right — use digits only, with country code if outside Nigeria." }, { status: 400 });
      }
    }
    const b = {
      email,
      billerCode: cap(raw.billerCode, 64),
      itemCode: cap(raw.itemCode, 64),
      billerName: cap(raw.billerName, 120),
      identifier: cap(raw.identifier, 64),
      identifierLabel: cap(raw.identifierLabel, 60),
      country: cap(raw.country, 2),
      payIn: cap(raw.payIn, 3),
      recipientWhatsapp,
      userId: null as string | null, // never trust a client-supplied user id
      ref: cleanRef(raw.ref),
      rep: cleanRep(raw.rep),
    };
    // amountLocal replaces amountNgn; accept both for backward-compat with any cached client.
    const amountLocal = raw.amountLocal ?? raw.amountNgn;
    for (const k of ["billerCode", "itemCode", "billerName", "identifier", "identifierLabel"] as const) {
      if (!b[k]) return NextResponse.json({ error: `Missing ${k}` }, { status: 400 });
    }
    if (!amountLocal || !Number.isFinite(Number(amountLocal)) || Number(amountLocal) <= 0) {
      return NextResponse.json({ error: "Missing amount" }, { status: 400 });
    }

    // Country: validate against supported list, default NG (existing behaviour).
    const countryCode = isSupportedCountry((b.country ?? "").toUpperCase())
      ? (b.country as string).toUpperCase()
      : DEFAULT_COUNTRY;
    const country = getCountry(countryCode);

    // ---- Launch gates ------------------------------------------------------
    // Ghana is built but switched off until ready. Pay-in-£ (Stripe) has been removed: naira only.
    //   NEXT_PUBLIC_GH_ENABLED=1       allow Ghana
    if (countryCode === "GH" && process.env.NEXT_PUBLIC_GH_ENABLED !== "1") {
      return NextResponse.json({ error: "Ghana is coming soon." }, { status: 400 });
    }
    if (b.payIn !== "ngn") {
      return NextResponse.json({ error: "Please pay in naira." }, { status: 400 });
    }

    const identifier = String(b.identifier).trim();

    // Provider rules checked server-side before any money moves (plan exists, fixed price, min/max).
    const purchase = await checkPurchase(b.billerCode, b.itemCode, Number(amountLocal));
    if (!purchase.ok) return NextResponse.json({ error: purchase.error }, { status: 400 });

    let v: { name: string | null } = { name: null };
    try {
      v = await validateCustomer(b.itemCode, b.billerCode, identifier);
    } catch (err) {
      // Airtime/data have no validation; only hard-fail for validatable billers
      const noValidate = /VTU|AIRTIME|DATA|BROADBAND|SURFLINE|POSTPAID PAYMENT/i.test(`${b.billerName} ${b.itemCode}`);
      if (!noValidate) throw err;
    }

    // Can we deliver this right now? Asked before any payment link exists, so nobody pays for something we can't vend.
    const cover = await walletCovers(Number(amountLocal), { context: `${b.billerName}`, failover: true, provider: providerForBiller(b.billerCode, b.itemCode) });
    if (!cover.ok) {
      // Keep a record so the team can follow the customer up. Nothing is charged. Never blocks the reply.
      try {
        await supabaseAdmin().from("blocked_checkouts").insert({
          email: b.email ?? null,
          phone: b.recipientWhatsapp ?? null,
          biller_name: b.billerName,
          item_code: b.itemCode,
          identifier,
          amount_ngn: Number(amountLocal),
          wallet_balance_ngn: cover.balance,
          provider: providerForBiller(b.billerCode, b.itemCode),
        });
      } catch (err) {
        console.error("[checkout] could not save blocked checkout", err);
      }
      return NextResponse.json({ error: BACK_SOON_MESSAGE, busy: true }, { status: 503, headers: { "Retry-After": "120" } });
    }

    // ---- Naira path (Nigeria domestic, paid via Paystack) -----------------
    if (b.payIn === "ngn") {
      if (countryCode !== "NG") {
        return NextResponse.json({ error: "Naira payment is only available for Nigeria." }, { status: 400 });
      }
      // "transfer" orders are paid by bank transfer to a Flutterwave account (see /api/flutterwave/transfer-account).
      const transfer = raw.payMethod === "transfer";
      // "wallet" pays from the signed-in customer's Nolgic balance. Only for the account that is signed in.
      const wallet = raw.payMethod === "wallet";
      // Bank transfer runs on Paygrid when it is switched on (no card fee, money lands in Nolgic's bank account).
      const viaPaygrid = transfer && paygridTransferOn() && paygridConfigured();
      if (walletOnly() && !wallet && !viaPaygrid) {
        return NextResponse.json({ error: "Pay from your Nolgic wallet. Card and bank payments are paused." }, { status: 400 });
      }
      if (wallet && sessionEmail(req) !== b.email) {
        return NextResponse.json({ error: "Sign in to pay from your wallet." }, { status: 401 });
      }
      // Wallet payments need the customer's 4-digit wallet PIN. Checked before any order is created.
      if (wallet) {
        const v = await verifyWalletPin(b.email, String(raw.walletPin ?? ""));
        if (v === "not_set") return NextResponse.json({ error: "Set your 4-digit wallet PIN first." }, { status: 400 });
        if (v === "locked") return NextResponse.json({ error: "Too many wrong PINs. Try again in 15 minutes." }, { status: 429 });
        if (v !== "ok") return NextResponse.json({ error: "That PIN isn't right." }, { status: 401 });
      }
      const rail = viaPaygrid ? "paygrid" : transfer ? "flutterwave" : wallet ? "wallet" : ngnPayProvider();
      // Repeat monthly: card on Paystack only, with the customer's explicit consent, and only when switched on.
      const wantsRepeat = raw.repeatMonthly === true;
      if (wantsRepeat && (walletOnly() || transfer || rail !== "paystack" || raw.repeatConsent !== true || !recurringEnabled())) {
        return NextResponse.json({ error: "Monthly repeat isn't available for this payment. Please pay once instead." }, { status: 400 });
      }
      if (!wallet && !viaPaygrid && (rail === "flutterwave" ? !flwPayConfigured() : !paystackConfigured())) {
        return NextResponse.json({ error: "Naira payments aren't available yet — please check back soon." }, { status: 503 });
      }
      const amountNgn = Math.round(Number(amountLocal));
      const maxNgn = ngnMaxOrder(country.maxLocal);
      if (!Number.isFinite(amountNgn) || amountNgn < (country.minDomestic ?? country.minLocal) || amountNgn > maxNgn) {
        return NextResponse.json(
          { error: `Amount must be between ${money(country.minDomestic ?? country.minLocal, "NG")} and ${money(maxNgn, "NG")}` },
          { status: 400 }
        );
      }
      // The fee depends on the kind of product. Take that from the provider's own catalogue where we can
      // (never from a name typed in the browser); Flutterwave has no such entry, so fall back to the request.
      const feeKind = feeKindOf(
        purchase.ok && purchase.item
          ? purchase.item
          : { biller_code: b.billerCode, item_code: b.itemCode, biller_name: b.billerName }
      );
      // A friend’s invite or an earned credit can waive the service fee (only when referrals are switched on; otherwise this changes nothing).
      const waiver = await planFeeWaiver({ email: b.email, ref: b.ref, feeNgn: ngnServiceFee(amountNgn, feeKind) });
      // A referral waiver wins. Otherwise a first order from a new customer gets the new-customer discount.
      const feeNgn = waiver.mode === "none" ? waiver.fee - (await newCustomerWaive(b.email, waiver.fee)) : waiver.fee;
      // Card and bank payers cover Paystack's charge (wallet and transfer do not). Off unless NEXT_PUBLIC_PAYSTACK_CARD_SURCHARGE=1.
      const cardSurchargeNgn = !wallet && !transfer && rail === "paystack" && cardSurchargeOn() ? paystackCardFee(amountNgn + feeNgn) : 0;
      // Bank transfer (Paygrid) carries a flat fee instead.
      const transferFee = viaPaygrid ? transferFeeNgn() : 0;
      const totalNgn = amountNgn + feeNgn + cardSurchargeNgn + transferFee;

      // Same meter / number, same plan, same amount, already paid for a few minutes ago? Don't take it twice.
      const dupN = await findRecentPaidDuplicate({ identifier, billerCode: b.billerCode, itemCode: b.itemCode, amountNgn });
      if (dupN) return NextResponse.json({ error: duplicateMessage(dupN.id), duplicate: true, orderId: dupN.id }, { status: 409 });

      // Naira limits: large orders need a verified account, and totals per email and per meter/number are capped per day.
      const controlsN = await checkNgnControls({
        email: b.email,
        identifier,
        amountNgn: totalNgn,
        signedInEmail: sessionEmail(req),
      });
      if (!controlsN.ok) {
        if (controlsN.alert) {
          alertFounder(
            "Order blocked by payment controls",
            `Email: ${b.email}\nIP: ${ip}\nReason: ${controlsN.reason}\nAmount: ₦${totalNgn.toLocaleString()} · ${b.billerName}`
          );
        }
        return NextResponse.json({ error: controlsN.message, blocked: controlsN.reason }, { status: 403 });
      }

      // Velocity check works in pence; approximate with the NGN rate (reference only).
      const approxPence = Math.round((totalNgn / Number(process.env.NGN_PER_GBP ?? country.fxDefault)) * 100);
      const velN = await velocityCheck({ email: b.email, ip, amountGbpPence: approxPence });
      if (velN.blocked) {
        alertFounder(
          "Order blocked by velocity check",
          `Email: ${b.email}\nIP: ${ip}\nReason: ${velN.reason}\nAmount: ₦${totalNgn.toLocaleString()} · ${b.billerName} · NG (${rail === "flutterwave" ? "Flutterwave" : "Paystack"})`
        );
        return NextResponse.json(
          { error: "For your security this order needs review. Please contact nolgichq@gmail.com if you believe this is a mistake." },
          { status: 403 }
        );
      }

      const dbN = supabaseAdmin();
      const { data: orderN, error: errN } = await dbN
        .from("orders")
        .insert({
          user_id: b.userId ?? null,
          email: b.email,
          ip,
          country: "NG",
          currency: "NGN",
          payment_provider: rail,
          biller_code: b.billerCode,
          item_code: b.itemCode,
          biller_name: b.billerName,
          identifier,
          identifier_label: b.identifierLabel,
          customer_name: v.name,
          recipient_whatsapp: b.recipientWhatsapp ?? null,
          amount_ngn: amountNgn,
          service_fee_local: feeNgn,
          ...(transferFee > 0 ? { transfer_fee_ngn: transferFee } : {}),
          fx_ngn_per_gbp: Number(process.env.NGN_PER_GBP ?? country.fxDefault), // reference only
          service_fee_pence: 0,
          amount_gbp_pence: 0, // not a GBP order
          status: "pending_payment",
          ...(orderIsTest(rail as "flutterwave" | "paystack" | "paygrid") ? { is_test: true } : {}), // only written in test mode, so live orders never touch the column
        })
        .select("id")
        .single();
      if (errN) throw errN;
      await commitFeeWaiver(waiver, b.email, orderN.id);
      await tagRep(orderN.id, b.rep); // credit the sales rep whose link brought this customer (best effort, never blocks payment)

      if (wallet) {
        try {
          const paid = await payOrderFromWallet(orderN.id, b.email, totalNgn);
          return NextResponse.json({ url: `/order/${orderN.id}?paid=1`, orderId: orderN.id, total: `₦${totalNgn.toLocaleString()}`, paid: true, outcome: paid.outcome });
        } catch (e: any) {
          await dbN.from("orders").delete().eq("id", orderN.id).eq("status", "pending_payment");
          if (e instanceof WalletError) return NextResponse.json({ error: e.message }, { status: 400 });
          throw e;
        }
      }

      const appUrlN = process.env.NEXT_PUBLIC_APP_URL!;
      if (transfer) {
        // No hosted payment here: the order page issues the bank account and shows it.
        return NextResponse.json({ url: `/order/${orderN.id}?pay=transfer`, orderId: orderN.id, total: `₦${totalNgn.toLocaleString()}` });
      }
      if (rail === "flutterwave") {
        const fw = await flwInitialize({
          email: b.email,
          name: v.name,
          amountNgn: totalNgn,
          orderId: orderN.id,
          redirectUrl: `${appUrlN}/order/${orderN.id}?paid=1`,
          description: `${b.billerName} — ₦${amountNgn.toLocaleString()}`,
        });
        await dbN.from("orders").update({ flw_pay_ref: fw.txRef }).eq("id", orderN.id);
        return NextResponse.json({ url: fw.link, orderId: orderN.id, total: `₦${totalNgn.toLocaleString()}` });
      }
      // The plan is stored as pending. It only becomes active when Paystack confirms a reusable card (see the webhook).
      const repeatPlan = wantsRepeat
        ? await createPendingPlan({
            email: b.email,
            billerCode: b.billerCode,
            itemCode: b.itemCode,
            billerName: b.billerName,
            identifier,
            identifierLabel: b.identifierLabel,
            customerName: v.name,
            feeKind,
            amountNgn,
            ip,
          })
        : null;
      const init = await initializeTransaction({
        email: b.email,
        amountNgn: totalNgn,
        orderId: orderN.id,
        callbackUrl: `${appUrlN}/order/${orderN.id}?paid=1`,
        ...(repeatPlan ? { channels: ["card"] } : {}),
        metadata: { order_id: orderN.id, ...(repeatPlan ? { recurring_plan_id: repeatPlan.id } : {}) },
      });
      await dbN.from("orders").update({ paystack_reference: init.reference }).eq("id", orderN.id);

      return NextResponse.json({ url: init.authorizationUrl, orderId: orderN.id, total: `₦${totalNgn.toLocaleString()}` });
    }

  } catch (e: any) {
    // Only pass through errors we raised on purpose (provider validation, amount range);
    // never leak database / Stripe / Paystack internals to the browser.
    console.error("[checkout] failed", e);
    const msg0 = String(e?.message ?? "");
    const safe =
      (e?.name === "FlwError" && !/^(Flutterwave|VTpass|Paybeta) /i.test(msg0)) ||
      e?.name === "PaystackError" ||
      /^Amount must be between/.test(msg0);
    return NextResponse.json({ error: safe ? e.message : "Checkout failed — please try again." }, { status: safe ? 400 : 500 });
  }
}
