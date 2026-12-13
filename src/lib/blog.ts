// Blog posts for nolgic.com. Add a post here and it appears on /blog, gets its own page and joins the sitemap.
// Keep claims to what Nolgic actually does (see /legal). No delivery-time promises, no competitor names.

export type Section = { heading: string; paras: string[] };
export type Post = {
  slug: string;
  title: string;
  description: string;
  date: string; // YYYY-MM-DD
  sections: Section[];
};

export const posts: Post[] = [
  {
    slug: "how-to-pick-a-data-bundle-online-nigeria",
    title: "How to pick a data bundle online in Nigeria: size, validity and the plan name",
    description: "Read a data bundle name before you pay: the size, how long it lasts and any tag. Check the number and network first, because data cannot be reversed once it is sent.",
    date: "2026-12-06",
    sections: [
      {
        heading: "Pick the network first",
        paras: [
          "Data is sold per network. Choose the network the phone number is registered on, such as MTN, Airtel, Glo or 9mobile. A bundle bought on the wrong network is not credited to the number.",
        ],
      },
      {
        heading: "Read the plan name",
        paras: [
          "Each plan shows its size, such as 1GB or 20GB, and how long it lasts, such as 2 days, 30 days or 1 year. Choose the size and the validity you need, and check that they match the bundle you pick.",
          "Some plans carry an SME tag in the name. SME data is aimed at small businesses and can work differently from a standard personal plan, so read the full name and any terms before you pay. If you want a standard personal bundle, pick one without the tag.",
        ],
      },
      {
        heading: "Check the total",
        paras: [
          "The price on the plan is the price you pay, shown before you pay in naira. Nolgic does not add a service fee to data. Card, bank transfer and USSD payments can carry the payment provider's own fee.",
        ],
      },
      {
        heading: "If the bundle does not arrive",
        paras: [
          "Check the number and network you entered. If the payment did not go through, we refund you as described in our refund policy. Read what to do if a bill payment fails for the next steps.",
        ],
      },
    ],
  },
  {
    slug: "how-to-buy-airtime-online-nigeria-all-networks",
    title: "How to buy airtime online in Nigeria on MTN, Airtel, Glo and 9mobile",
    description: "Buy airtime for any Nigerian network online in naira. Check the number and the network before you pay, because delivered airtime cannot be reversed.",
    date: "2026-12-02",
    sections: [
      {
        heading: "Which networks you can buy",
        paras: [
          "Nolgic sells airtime for MTN, Airtel, Glo and 9mobile. Pick the network that the phone number is registered on, not the network the person uses most. A number on the wrong network does not receive the top-up.",
        ],
      },
      {
        heading: "Steps",
        paras: [
          "Open the airtime section on nolgic.com and pick the network.",
          "Enter the phone number and the amount. Check the total before you pay. Airtime has no service fee on Nolgic. Card, bank transfer and USSD payments can carry the payment provider's fee.",
          "Pay on the secure payment page. Your card details never reach Nolgic.",
        ],
      },
      {
        heading: "Buying for someone else",
        paras: [
          "You can buy airtime for another phone, such as a relative's. Type their number, not yours, and check it twice. Airtime has no account-name check, so the number you enter is the number that is credited.",
        ],
      },
      {
        heading: "If the airtime does not arrive",
        paras: [
          "If a top-up fails after you pay, we refund you as described in our refund policy. Delivered airtime cannot be reversed, which is why the number check matters.",
        ],
      },
    ],
  },
  {
    "slug": "how-to-pay-dstv-online-nigeria-2026",
    "title": "How to pay your DStv subscription online in Nigeria (2026)",
    "description": "Three ways to renew DStv online: DStv's own site, your bank app, or Nolgic. Check your smartcard number and the price before you pay.",
    "date": "2026-12-01",
    "sections": [
      {
        "heading": "Three ways to pay",
        "paras": [
          "You can renew DStv online through DStv's own site or app, through your bank's app, or through Nolgic. Pick whichever you already use. The steps are short on each."
        ]
      },
      {
        "heading": "DStv's own site or app",
        "paras": [
          "Go to dstv.com/en-ng or open the MyDStv app. Enter your smartcard number, follow the prompts and pay. The payment goes straight to DStv, with no middleman."
        ]
      },
      {
        "heading": "Your bank's app or USSD",
        "paras": [
          "In most Nigerian bank apps, open bill payments, choose DStv as the biller and enter your smartcard number. Some banks also offer a USSD code for this."
        ]
      },
      {
        "heading": "Pay on Nolgic",
        "paras": [
          "Go to Cable TV, then DStv. Enter your smartcard number and check the name that comes up before you go on. Choose your package and pay. The price and any service fee are shown before you pay, and you get a receipt by email.",
          "If a bill fails after you pay, your money comes back. You do not need to chase us."
        ]
      },
      {
        "heading": "Before you pay",
        "paras": [
          "Check your smartcard number. It is printed on the back of your decoder or on the card, and a wrong number goes to the wrong account.",
          "Check the current price on dstv.com/en-ng. DStv sets its prices, and they change.",
          "Pay before your subscription runs out, so your channels are not cut off."
        ]
      },
      {
        "heading": "Paying for someone else",
        "paras": [
          "You can pay for another person's subscription. Enter their smartcard number, not yours, and check the name before you pay."
        ]
      }
    ]
  },
  {
    slug: "fund-your-nolgic-wallet-by-bank-transfer",
    title: "How to fund your Nolgic wallet by bank transfer or card",
    description: "Open a Nolgic wallet, fund it by bank transfer or card from ₦500, and pay bills from one balance. Here is how the top-up works.",
    date: "2026-11-30",
    sections: [
      {
        heading: "What a wallet is for",
        paras: [
          "A Nolgic wallet is a naira balance you pay bills from. Once it is funded, electricity, DStv, GOtv, airtime, data and exam PINs are one tap each, with no card details to enter again.",
        ],
      },
      {
        heading: "Open your wallet",
        paras: [
          "Open a wallet from your account. We need your name and your BVN or NIN, as they appear on your bank account. Flutterwave checks these numbers and holds them. Nolgic does not store them.",
        ],
      },
      {
        heading: "Fund it by bank transfer",
        paras: [
          "Once your wallet is open, your account page shows a bank account number for transfers. Send the money from your own bank app or USSD to that number, and it lands in your wallet. Check the amount and the account name before you send.",
        ],
      },
      {
        heading: "Fund it by card",
        paras: [
          "You can also top up by card from ₦500. Pick an amount or type one in, check the total, and pay on the secure payment page. The balance updates once the payment is confirmed.",
        ],
      },
      {
        heading: "If a bill fails, the money comes back",
        paras: [
          "If a delivery fails, the money is refunded to your wallet automatically, so there is no refund to chase. Your balance always shows what you have left before you pay.",
        ],
      },
      {
        heading: "Fees",
        paras: [
          "Airtime and data have no service fee. Electricity, TV and exam PINs carry a small Nolgic service fee, shown before you pay. Card and bank transfer payments also carry the payment provider's fee.",
        ],
      },
    ],
  },
  {
    slug: "pay-dstv-airtime-electricity-online-nigeria",
    title: "How to pay DSTV, airtime and electricity online in Nigeria, from one wallet",
    description: "Pay DStv, airtime, data and electricity bills online in naira. Save your numbers, and get your money back to your wallet if a delivery fails.",
    date: "2026-11-29",
    sections: [
      {
        heading: "Why one wallet helps",
        paras: [
          "Paying a bill online usually means a card, a bank app and a fresh set of details each time. A Nolgic wallet keeps the money in one place, so each bill is one tap from your balance.",
        ],
      },
      {
        heading: "Pay DStv online",
        paras: [
          "Choose DStv, enter your smartcard or IUC number, and pay from your wallet or by card. Save the number so your next subscription takes one tap.",
        ],
      },
      {
        heading: "Buy airtime and data",
        paras: [
          "Pick the network, enter the phone number and choose the amount. Check the number before you pay, because a delivered top-up cannot be reversed.",
        ],
      },
      {
        heading: "Pay your electricity bill",
        paras: [
          "Enter your meter number and the amount. Your token appears on the page and is emailed to you.",
        ],
      },
      {
        heading: "If a delivery fails, your money comes back",
        paras: [
          "If a delivery fails, the money is refunded to your wallet automatically, so there is no refund to chase.",
        ],
      },
      {
        heading: "You don't need an account to buy",
        paras: [
          "You can still pay by card with just your email. Open a wallet when you want one-tap payments.",
        ],
      },
      {
        heading: "Fees",
        paras: [
          "Airtime and data have no service fee. Electricity and TV carry a small Nolgic service fee, shown before you pay. Card, bank transfer and USSD payments also carry the payment provider's fee.",
        ],
      },
    ],
  },
  {
    slug: "how-to-buy-mtn-airtime-online-nigeria",
    title: "How to buy MTN airtime online in Nigeria",
    description: "Buy MTN airtime from your phone, in naira. Check the number before you pay, because a delivered top-up cannot be reversed.",
    date: "2026-11-29",
    sections: [
      {
        heading: "What you need",
        paras: [
          "The phone number that should receive the airtime. Airtime has no account-name check, so the number you type is the number that gets credited.",
        ],
      },
      {
        heading: "Steps",
        paras: [
          "Open the airtime section on nolgic.com and pick MTN.",
          "Enter the phone number, then the amount. Check the total before you pay. Nolgic does not add a service fee. Card, bank transfer and USSD payments carry the payment provider's fee.",
          "Pay with your card in naira on the secure payment page. Your card details never reach Nolgic.",
        ],
      },
      {
        heading: "Buying MTN data too",
        paras: [
          "For MTN data bundles, use the data option in the same section and pick the bundle you want. The steps are the same as for airtime.",
        ],
      },
      {
        heading: "Before you pay",
        paras: [
          "A delivered top-up cannot be reversed, so check the number first. If a payment does not go through, we refund you as described in our refund policy.",
        ],
      },
    ],
  },
  {
    slug: "how-to-pay-gotv-online-nigeria",
    title: "How to pay GOtv online in Nigeria",
    description: "Renew a GOtv subscription from your phone in naira. Find your IUC number, check the account name and pick the new 2026 package before you pay.",
    date: "2026-12-13",
    sections: [
      {
        heading: "What you need",
        paras: [
          "You need the 10-digit IUC number for your GOtv decoder. It is usually on a sticker under the decoder. You can also dial *288# to see it on screen. Choose the package you want to renew or change.",
        ],
      },
      {
        heading: "Steps",
        paras: [
          "Open the TV section on nolgic.com, pick GOtv, and enter the IUC number. Nolgic shows the account name linked to that number. Check that it is yours before you continue.",
          "Choose the package and check the total before you pay. GOtv packages changed on 5 November 2026, and the entry package now starts at ₦4,000 a month. The total includes a small Nolgic service fee, shown before you pay.",
          "Pay from your Nolgic wallet, or by card, bank transfer or USSD on the secure payment page. Paying from your wallet costs less, because there is no card charge. Your card details never reach Nolgic.",
        ],
      },
      {
        heading: "Before you pay",
        paras: [
          "Once a subscription has been delivered to the decoder you confirmed, it cannot be moved to a different decoder. Double-check the IUC number first.",
          "If the number on the sticker is hard to read, call GOtv customer care before you pay rather than guessing a digit.",
        ],
      },
    ],
  },
  {
    slug: "how-to-pay-dstv-online-nigeria",
    title: "How to pay DStv online in Nigeria",
    description: "Pay a DStv subscription from your phone in naira. Check the name on the smartcard before you pay, and pick the new 2026 package.",
    date: "2026-12-13",
    sections: [
      {
        heading: "What you need",
        paras: [
          "You need the smartcard or IUC number printed on your DStv decoder or on your account. Choose the package you want to renew or change.",
        ],
      },
      {
        heading: "Paying a DStv subscription for a relative",
        paras: [
          "If the decoder belongs to someone else, get their smartcard or IUC number and check the account name that Nolgic shows against the person whose decoder it is. The name is the check, and a delivered subscription cannot be moved, as explained below.",
        ],
      },
      {
        heading: "Steps",
        paras: [
          "Open the TV section on nolgic.com, pick DStv, and enter the smartcard or IUC number. Nolgic shows the account name linked to that number. Check that it is yours before you continue.",
          "Choose the package and check the total before you pay. DStv packages changed on 5 November 2026: the entry package now starts at ₦6,000 a month, and Premium is ₦44,500. The total includes a small Nolgic service fee, shown before you pay.",
          "Pay from your Nolgic wallet, or by card, bank transfer or USSD on the secure payment page. Paying from your wallet costs less, because there is no card charge. Your card details never reach Nolgic.",
        ],
      },
      {
        heading: "Before you pay",
        paras: [
          "Once a subscription has been delivered to the smartcard you confirmed, it cannot be moved to a different decoder. Double-check the number first. If a payment does not go through, we refund you as described in our refund policy.",
        ],
      },
    ],
  },
  {
    slug: "how-to-buy-airtime-and-data-online-nigeria",
    title: "How to buy airtime and data online in Nigeria",
    description: "Top up airtime or buy data for MTN, Glo, Airtel or 9mobile from your phone, in naira.",
    date: "2026-11-17",
    sections: [
      {
        heading: "Steps",
        paras: [
          "Open the airtime or data section on nolgic.com. Pick your network: MTN, Glo, Airtel or 9mobile.",
          "Enter the phone number that should receive the top-up, then the amount or data plan. Check the number carefully, because airtime and data have no account-name check.",
          "Review the total and pay in naira, from your Nolgic wallet or by card, bank transfer or USSD. Nolgic does not add a service fee to airtime or data, and paying from your wallet avoids the card charge. The top-up is sent to the number you entered.",
        ],
      },
      {
        heading: "If something looks wrong",
        paras: [
          "If you enter the wrong number, a delivered top-up cannot be reversed. If a payment does not go through, we refund you as described in our refund policy.",
        ],
      },
    ],
  },
  {
    slug: "pay-someone-else-s-bill-from-abroad",
    title: "Pay a bill for someone in Nigeria from abroad",
    description: "Send a family member in Nigeria a link so they can choose their own bill, and you pay it from wherever you are.",
    date: "2026-11-17",
    sections: [
      {
        heading: "Why it helps",
        paras: [
          "Many people in the diaspora pay electricity, TV or airtime for relatives at home. Pay for Me lets the person in Nigeria choose what needs paying, then you pay it online.",
        ],
      },
      {
        heading: "How it works",
        paras: [
          "The person in Nigeria creates a request on nolgic.com with the bills they need paid. They share the link with you.",
          "You open the link, check each bill and its total, and pay in naira. Nolgic then pays each bill to the number or meter the request lists.",
        ],
      },
      {
        heading: "Check before you pay",
        paras: [
          "Make sure the meter, smartcard or phone number on the request is the right one. Once a bill has been delivered to that number, it cannot be reversed.",
        ],
      },
    ],
  },
  {
    slug: "how-to-pay-electricity-bill-online-nigeria",
    title: "How to pay your electricity bill online in Nigeria",
    description: "Pay prepaid electricity from your phone in naira. Check the meter number and account name before you pay.",
    date: "2026-11-17",
    sections: [
      {
        heading: "What you need",
        paras: [
          "You need your meter number, which is printed on the meter and on past receipts. Check that it is the meter for the property you are paying for.",
        ],
      },
      {
        heading: "Steps",
        paras: [
          "Open the electricity section on nolgic.com and enter your meter number. Where the provider supports it, Nolgic shows the account name linked to that meter. Confirm it before you continue.",
          "Enter the amount you want to buy. Check the total before you pay, which includes a small Nolgic service fee.",
          "Pay from your Nolgic wallet, or by card, bank transfer or USSD on the secure payment page. Paying from your wallet costs less, because there is no card charge. Your token is sent for delivery to the meter you confirmed.",
        ],
      },
      {
        heading: "Before you pay",
        paras: [
          "Once a token has been delivered to the meter you confirmed, it cannot be moved to a different meter. If the account name does not match, stop and check the number.",
        ],
      },
    ],
  },
  {
    slug: "how-to-buy-jamb-and-waec-exam-pins-online",
    title: "How to buy JAMB and WAEC exam PINs online",
    description: "Buy exam PINs for JAMB and WAEC from your phone in naira, and check your details before you pay.",
    date: "2026-11-17",
    sections: [
      {
        heading: "Before you start",
        paras: [
          "Check which exam and year you are registering for, and make sure you have the details the exam body asks for. Look at the exam body's own instructions if you are unsure.",
        ],
      },
      {
        heading: "Steps",
        paras: [
          "Open the exams page on nolgic.com and choose the exam you need.",
          "Enter the details requested on the page. Check them carefully, because a PIN that has been delivered cannot be reversed.",
          "Review the total and pay in naira. The total includes a small Nolgic service fee, shown before you pay.",
        ],
      },
      {
        heading: "If you need help",
        paras: [
          "If something on your order looks wrong, contact us before you use the PIN. Our refund policy explains what happens if a delivery fails.",
        ],
      },
    ],
  },
  {
    slug: "what-to-do-if-a-bill-payment-fails",
    title: "What to do if a bill payment fails on Nolgic",
    description: "What happens to your money if a bill payment does not go through, and how to get help quickly.",
    date: "2026-11-17",
    sections: [
      {
        heading: "What happens to your money",
        paras: [
          "If delivery fails for any reason, Nolgic refunds you in full to the card or account you paid with. The refund is automatic and does not need a request from you.",
          "Banks can take a few working days to show the refund on your statement. The timing depends on your bank.",
        ],
      },
      {
        heading: "When to contact us",
        paras: [
          "If a payment is still showing as pending after a while, or you were charged but have no confirmation, contact us with the order details. Keep your payment receipt.",
          "If you believe a bill was delivered to the wrong number despite showing the correct account name, contact us within 48 hours so we can investigate with the provider.",
        ],
      },
    ],
  },
  {
    slug: "is-it-safe-to-pay-bills-online-nigeria",
    title: "Is it safe to pay bills online in Nigeria?",
    description: "How to check a bill payment site before you pay: the account name, the total, the refund rule and the receipt.",
    date: "2026-11-18",
    sections: [
      {
        heading: "Short answer",
        paras: [
          "Paying a bill online is safe when the site shows you who the payment is for before you pay, makes the total clear, and says what happens if delivery fails. Check those three things every time.",
        ],
      },
      {
        heading: "Check the account name first",
        paras: [
          "Before any money moves, the meter, smartcard or phone number should come back with a name. On nolgic.com you see that name and confirm it is the right person or household.",
          "If the name is not the one you expect, stop and check the number. A mistyped meter or smartcard number is the most common reason a bill goes to the wrong place.",
        ],
      },
      {
        heading: "Check the total",
        paras: [
          "The total you see before you pay should be everything you pay. Electricity and TV include a small Nolgic service fee, shown before you pay. Airtime and data have none. Card, bank transfer and USSD payments also carry the payment provider's fee.",
        ],
      },
      {
        heading: "Check what happens if it fails",
        paras: [
          "Look for a clear refund rule. On Nolgic, if the provider rejects the payment or delivery fails, we refund you in full to the card or account you paid with. You do not need to ask for it.",
          "Refunds show on your statement after your bank processes them, which can take a few working days.",
        ],
      },
      {
        heading: "Keep your receipt",
        paras: [
          "After you pay, keep the receipt or order number. If you are charged but have no confirmation, contact us with the order number so we can look it up.",
        ],
      },
      {
        heading: "Your card details",
        paras: [
          "Card payments happen on the secure payment page of our payment provider. Your card details never reach Nolgic.",
        ],
      },
    ],
  },
  {
    slug: "pay-bills-online-in-nigeria-from-any-state",
    title: "Pay bills online in Nigeria from any state, or from abroad",
    description: "Pay for DStv, airtime, data, electricity and exam PINs in naira from wherever you live in Nigeria, or send a bill link to family from abroad.",
    date: "2026-11-21",
    sections: [
      {
        heading: "Pay from your phone, wherever you are",
        paras: [
          "You do not need to travel to a shop or agent to pay a bill. Nolgic runs in your phone's browser, so you can pay from home, at work or in another city.",
          "Pay with your card in naira on the secure payment page. Your card details never reach Nolgic.",
        ],
      },
      {
        heading: "What you can pay for",
        paras: [
          "You can pay a DStv subscription, buy airtime or data for MTN, Glo, Airtel or 9mobile, pay your electricity bill, and buy JAMB and WAEC exam PINs. Each guide on this blog walks through one of these.",
          "Read the guide for the bill you are paying before you start, because each one asks for a different number: a smartcard or IUC number, a phone number or a meter number.",
        ],
      },
      {
        heading: "Check the name before you pay",
        paras: [
          "For DStv and electricity, Nolgic shows the account name linked to the number you enter. Check that it is yours before you continue.",
          "Airtime and data have no account-name check, so double-check the phone number. A delivered top-up cannot be reversed.",
        ],
      },
      {
        heading: "Pay for family from abroad",
        paras: [
          "If you live outside Nigeria and want to pay a bill for a relative at home, they can create a Pay for Me request on nolgic.com listing the bills to be paid. They send you the link, and you pay it from wherever you are.",
          "Read the full guide on paying a bill for someone in Nigeria from abroad before you send the link.",
        ],
      },
      {
        heading: "If a payment does not go through",
        paras: [
          "If a payment fails, Nolgic refunds you as described in our refund policy. Read what to do if a bill payment fails for the steps to take and when to contact us.",
        ],
      },
    ],
  },
];

export const getPost = (slug: string) => posts.find((p) => p.slug === slug);
