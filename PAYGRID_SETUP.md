# Bank transfer with Paygrid

Customers tap **Pay ₦X by bank transfer**, get a one-time account number, and pay from their own bank app.
No card fee for them. The money lands straight in Nolgic's bank account at Paygrid's partner bank: there is no
Paygrid balance and nothing to withdraw. Off until you switch it on; Paystack and the wallet are unchanged.

## 1. One-time
1. Run `supabase/migrations/0048_paygrid.sql` in the Supabase SQL editor (adds `paygrid_reference`, allows the `paygrid` rail).
2. In Paygrid (your Nolgic merchant account) -> **Developers**:
   - Webhook URL: `https://www.nolgic.com/api/paygrid/webhook` (www host: webhooks don't follow redirects)
   - Copy the **webhook signing secret** and press **Send test webhook** once the env below is in.

## 2. Test first (Preview only)
```
PAYGRID_SECRET_KEY=sk_test_...          # Paygrid -> Developers, TEST mode
PAYGRID_WEBHOOK_SECRET=...              # Paygrid -> Developers
NEXT_PUBLIC_PAYGRID_TRANSFER=1          # shows the button
```
Keep the bills provider in sandbox. Buy ₦100 airtime -> **Pay by bank transfer** -> on the order page use the
"open Paygrid's test page" link -> **Simulate**. The order page should flip to delivered on its own.
Also try: send too little (Simulate a smaller amount), then the rest; and send too much (extra lands in the wallet).
A test payment never vends on a LIVE bills provider unless you set `PAYGRID_TEST_ALLOW_LIVE_VEND=1` for a supervised test.

## 3. Go live (once the partner bank is live on Paygrid)
Swap `PAYGRID_SECRET_KEY` for the `sk_live_...` key and redeploy. The webhook secret stays the same.

## Money rules
| What happens | Result |
|---|---|
| Exact amount | Bill delivered |
| Too much | Bill delivered, the extra goes to the customer's Nolgic wallet |
| Too little | Order waits; the page shows what's left (and a fresh account number if the first one has closed) |
| Too little and not finished within 2 hours | What they sent goes to their wallet, nothing is vended (`PAYGRID_SHORT_CUTOFF_MIN` to change) |
| Bill fails for sure | Full amount back to their wallet at once (a transfer can't be pulled back automatically) |
| Unclear bill outcome | needs_review, you're alerted, no guess |

A customer who wants wallet money in their bank instead replies to the refund email; send it by hand.

## How a payment is confirmed
The webhook is only a nudge. Nolgic asks Paygrid's API for the order (`NLG-<order id>`) and checks the mode, the
amount asked and the amount received before claiming the order once (pending_payment -> paid) and vending.
The order page poll and the daily reconcile sweep do the same check, so a missed webhook never strands a customer.

## Tests
`npm run test:paygrid` runs the money rules above against a fake database (no network, no real money).
