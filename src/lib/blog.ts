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
    slug: "what-happens-to-your-money-if-a-bill-fails",
    title: "What happens to your money if a Nolgic bill fails",
    description: "If a bill is not delivered, Nolgic refunds you automatically. Here is where the refund goes, how long it can take to show, and when to contact us.",
    date: "2026-12-28",
    sections: [
      {
        heading: "The short answer",
        paras: [
          "If delivery fails for any reason, Nolgic refunds the full amount you paid. You do not need to raise a request or fill in a form for the refund to start.",
          "The refund goes back to where the money came from. A payment made from your Nolgic wallet is refunded to your wallet, so the balance you see is the balance you can spend again.",
        ],
      },
      {
        heading: "How long it can take",
        paras: [
          "A wallet refund is credited to your balance when it is made. A refund to a card or bank account depends on your bank, and it can take a few working days to appear on your statement.",
          "If a bill is still showing as pending after a while, it is not yet clear whether it was delivered. We check those orders ourselves and either deliver them or refund you.",
        ],
      },
      {
        heading: "What is final",
        paras: [
          "Once a token, subscription or top-up has been delivered to the meter, smartcard or phone number you confirmed, it cannot be reversed or moved to another number. This is set by the service providers, not by Nolgic.",
          "That is why the details matter. Check the meter or smartcard name, and the phone number for airtime and data, before you confirm.",
        ],
      },
      {
        heading: "When to contact us",
        paras: [
          "Contact us if a payment is pending for longer than you expect, or if you were charged and have no confirmation. Keep your order details and your payment receipt.",
          "If you believe a bill went to the wrong number even though the correct account name was shown, contact us within 48 hours so we can investigate with the provider.",
        ],
      },
    ],
  },
  {
    slug: "one-naira-wallet-for-every-bill-on-nolgic",
    title: "Why a Nolgic wallet saves you time and money on bills",
    description: "Fund one naira wallet and pay electricity, DStv, GOtv, airtime, data and exam PINs from it. Here is how the wallet works and what it costs to use.",
    date: "2026-12-28",
    sections: [
      {
        heading: "One balance for every bill",
        paras: [
          "A Nolgic wallet is a naira balance you pay bills from. Electricity, DStv, GOtv, airtime, data and exam PINs all come out of the same balance, so you do not enter card details each time you pay.",
          "You can see what is left before you buy, which helps when you are paying for a family member or planning the month's bills.",
        ],
      },
      {
        heading: "Fund it when it suits you",
        paras: [
          "You can fund your wallet by bank transfer to the Nolgic account number shown on your account page, or by card from ₦500. Top up once and pay several bills from the same balance later.",
          "Bank transfers are sent from your own bank app or USSD. Check the amount and the account name before you send.",
        ],
      },
      {
        heading: "What it costs",
        paras: [
          "Airtime and data have no Nolgic service fee. Electricity, TV and exam PINs carry a small service fee, which is shown on its own line before you pay.",
          "Card and bank transfer top-ups also carry the payment provider's own fee, so the cheapest way to fund is the one your bank charges least for.",
        ],
      },
      {
        heading: "If something goes wrong",
        paras: [
          "If a bill is not delivered, the money is refunded to your wallet automatically. You do not need to chase a refund or wait for a card to be reversed.",
          "Keep a little in your wallet for the bills you pay most often, such as electricity or DStv, so you can renew on the day it is due.",
        ],
      },
    ],
  },
  {
    slug: "check-before-you-pay-a-bill-online-nigeria",
    title: "Check before you pay: buying a bill online on Nolgic",
    description: "Buying a bill on Nolgic takes a few steps. Here is what you see before you pay, so you can check the number, the total and the bill type first.",
    date: "2026-12-28",
    sections: [
      {
        heading: "Pick the bill",
        paras: [
          "Choose the service you want: electricity, DStv, GOtv, airtime, data or an exam PIN. Each service asks only for the details it needs.",
          "For electricity, enter your meter number and choose the DisCo. For TV, enter the smartcard or IUC number. For airtime and data, enter the phone number that should receive it.",
        ],
      },
      {
        heading: "Check the name and the total",
        paras: [
          "Where the provider supports it, Nolgic shows the account holder's name for the meter or smartcard before you pay. Check that name matches yours or the person you are paying for.",
          "The total is shown before you confirm. It is the amount you are buying plus a small service fee, and the fee is listed on its own line.",
        ],
      },
      {
        heading: "Pay from your wallet",
        paras: [
          "Confirm the payment and it is taken from your Nolgic wallet. If your wallet does not have enough, top it up first and then come back to the bill.",
          "Airtime and data are delivered to the number you entered, so check that number carefully. Once they are delivered, they cannot be moved to another phone.",
        ],
      },
      {
        heading: "After you pay",
        paras: [
          "Your order appears in your account with the status, the amount and the token or top-up details. Keep it until the bill is confirmed.",
          "If the order is not delivered, the money is refunded automatically. For help with a payment that is still pending, see our guide on what to do if a bill payment fails.",
        ],
      },
    ],
  },
  {
    slug: "how-to-buy-mtn-data-online-nigeria",
    title: "How to buy MTN data online in Nigeria",
    description: "Buy MTN data from your phone, in naira. Pick the bundle by its size and validity, check the number before you pay, and see what to do if the bundle does not arrive.",
    date: "2026-12-16",
    sections: [
      {
        heading: "What you need",
        paras: [
          "The MTN number that should receive the bundle. Data is sold per network, so the number must be an MTN line. A bundle bought on another network is not credited to an MTN number.",
        ],
      },
      {
        heading: "Steps",
        paras: [
          "Open the data section on nolgic.com and pick MTN.",
          "Choose the bundle. Each plan shows its size, such as 1GB or 20GB, and how long it lasts. Pick the size and validity you need.",
          "Check the total in naira before you pay. Nolgic does not add a service fee to data. Card, bank transfer and USSD payments can carry the payment provider's own fee.",
          "Pay on the secure payment page. Your card details never reach Nolgic.",
        ],
      },
      {
        heading: "Read the plan name",
        paras: [
          "Some plans carry an SME tag. SME bundles are aimed at small businesses and can work differently from a standard personal plan. If you want a standard personal bundle, pick one without the tag, and read any terms in the full plan name.",
        ],
      },
      {
        heading: "Before you pay",
        paras: [
          "Data cannot be reversed once it is sent, so check the MTN number before you pay. If a payment does not go through, we refund you as described in our refund policy.",
          "For a fuller guide to choosing a bundle, read how to pick a data bundle online in Nigeria.",
        ],
      },
    ],
  },
  {
    slug: "power-supply-credits-band-a-check-your-account",
    title: "Power supply credits: how to check if your DisCo owes you a refund",
    description: "Some electricity distribution companies are crediting customers over poor supply under the Band A tariff. Here is how to check your meter, your email and your account.",
    date: "2026-12-15",
    sections: [
      {
        heading: "What has been reported",
        paras: [
          "Nigeria's electricity distribution companies have started compensating customers for failing to provide the minimum 20 hours of daily power required under the Band A tariff, according to Legit.ng. The reports describe account credits worth tens of thousands of naira.",
          "The messages were sent by email and included account and meter details, tying the payments to regulatory compliance rather than goodwill, according to the same report.",
        ],
      },
      {
        heading: "How to check",
        paras: [
          "Search your inbox for emails from your DisCo sent in the last few weeks. Check the account and meter numbers in the email match your own meter.",
          "If you are on Band A, look at your meter statement or your DisCo app for any credit before you buy a new token.",
          "If nothing has arrived, do not assume you are owed money. Contact your DisCo with your meter number and ask whether you qualify.",
        ],
      },
      {
        heading: "Buying your next token on Nolgic",
        paras: [
          "Nolgic sells electricity tokens. We do not handle DisCo refunds or credits, so a credit on your DisCo account stays with the DisCo.",
          "Check the meter name that comes up on the pay page before you pay. The amount you pay is shown before you confirm, and if delivery fails, the money is refunded as described in our refund policy.",
        ],
      },
    ],
  },
  {
    slug: "diaspora-money-going-to-bills-in-nigeria",
    title: "Why more diaspora money is going to bills in Nigeria",
    description: "Diaspora inflows into Nigeria hit a record $23 billion in 2025. More of that money now goes to bills, not cash. Here is what that means if you send money home.",
    date: "2026-12-15",
    sections: [
      {
        heading: "The numbers",
        paras: [
          "In 2025, the Nigerian diaspora sent home a record $23 billion, the highest inflow in five years and close to 9 per cent of Nigeria's GDP, according to BusinessDay.",
          "The Central Bank of Nigeria has projected inflows of $26.13 billion for 2026, according to a report carried by MEXC News. The same report says the premium between official and parallel exchange rates had fallen to about 2 per cent by 9 December 2025.",
        ],
      },
      {
        heading: "Why bills are a better gift",
        paras: [
          "Many senders still face a trade-off between speed, cost and certainty when supporting relatives, according to BusinessDay. Paying a bill directly removes the question of what the money will be spent on.",
          "A UK-based fintech, MoneyHive, argues that bill payments are central to diaspora support, and that the real product people want is not money in Nigeria but a bill that is paid, according to BusinessDay.",
        ],
      },
      {
        heading: "Pay for someone on Nolgic",
        paras: [
          "On Nolgic you can pay a bill for someone you look out for, without sending them cash. Choose the service, enter the meter, smartcard or phone number, and check the name before you pay.",
          "If the bill cannot be delivered, the money is refunded as described in our refund policy. Nolgic does not hold your money or send it to a bank account.",
        ],
      },
    ],
  },
  {
    slug: "nerc-digital-bill-collection-what-changes",
    title: "NERC wants electricity bills paid digitally: what changes for you",
    description: "NERC has moved to phase out cash payments for electricity bills and to tighten who can collect them. Here is what that means for paying your DisCo bill.",
    date: "2026-12-15",
    sections: [
      {
        heading: "What NERC has ordered",
        paras: [
          "The Nigerian Electricity Regulatory Commission phases out cash payment for electricity bill collection and orders full digitisation, according to Legit.ng.",
          "The guidelines bar DisCos from using unlicensed collection agents. Third-party agents must be licensed by the Central Bank of Nigeria and NIBSS, and must have verifiable tax compliance, according to the same report.",
          "NERC has also set a limit on commission rates across payment platforms, according to Legit.ng.",
        ],
      },
      {
        heading: "What it means for you",
        paras: [
          "Pay your electricity bill through a licensed, digital channel and keep the receipt or token. A cash payment to an unknown person is harder to trace if something goes wrong.",
          "Check the agent or platform you use is licensed before you pay. Nolgic shows the meter name and the amount before you confirm, so you can see what you are paying for.",
        ],
      },
      {
        heading: "Pay digitally on Nolgic",
        paras: [
          "Electricity on Nolgic is paid online, from your card, bank transfer, USSD or Nolgic wallet, and the token is sent to the meter owner once it is delivered.",
          "If delivery fails, the money is refunded as described in our refund policy.",
        ],
      },
    ],
  },
  {
    slug: "dstv-gotv-festive-upgrade-2026-what-to-check",
    title: "DStv and GOtv festive upgrades to January 2027: what to check before you renew",
    description: "MultiChoice is offering free upgrades on some DStv and GOtv packages until 31 January 2027. Check your package and the total before you renew.",
    date: "2026-12-14",
    sections: [
      {
        heading: "What has been reported",
        paras: [
          "MultiChoice Nigeria is giving DStv and GOtv subscribers free upgrades from 7 December 2026 to 31 January 2027, with Premium on packages from ₦6,000, according to Brandspur. The offer covers new, existing and reconnecting customers.",
          "The reports say DStv Starter, Select and Sports subscribers can get the Premium upgrade. On GOtv, Starter and Select customers can access the Sports package, and the Easy package is excluded.",
          "DStv also reported that four more eMedia channels, eReality, eSeries, ePlesier and eXplore, are being added across DStv packages from 14 December 2026.",
        ],
      },
      {
        heading: "Check the offer on MultiChoice's side",
        paras: [
          "The offer is set by MultiChoice, not by Nolgic. Before you renew, check on dstv.com/en-ng or in the MyDStv app whether your package is included and what it changes on your account.",
          "Your smartcard or IUC number stays the same whatever package you choose. Check it before you pay, because a subscription that has been delivered cannot be moved to another decoder.",
        ],
      },
      {
        heading: "Renew on Nolgic",
        paras: [
          "Open the TV section on nolgic.com, pick DStv or GOtv, and enter the smartcard or IUC number. Check the name that comes up, then choose your package.",
          "Check the total before you pay. It shows the package price and any Nolgic service fee. Pay from your Nolgic wallet, which has no card charge, or by card, bank transfer or USSD on the secure payment page.",
        ],
      },
      {
        heading: "Pay before the subscription runs out",
        paras: [
          "Renew before your current subscription ends, so your channels are not cut off. If a payment does not go through, the money is refunded as described in our refund policy.",
        ],
      },
    ],
  },
  {
    slug: "electricity-tariff-2027-what-the-minister-has-said",
    title: "Electricity tariffs in 2027: what the minister has said so far",
    description: "The power minister has said there is no plan to raise electricity tariffs in 2027. Here is what has been said, and how to check your band before you pay.",
    date: "2026-12-14",
    sections: [
      {
        heading: "What has been said",
        paras: [
          "On 23 November 2026, Power Minister Joseph Tegbe said there is no plan to increase the electricity tariff in 2027, according to Punch and ARISE News reports.",
          "Separately, the government plans to settle the remaining ₦3.3 trillion it owes to electricity producers in 2027, after paying ₦1.23 trillion of a debt first estimated at ₦6 trillion, according to Vanguard.",
          "The president's power adviser has also said the electricity subsidy, which cost ₦1.93 trillion in 2025, should be phased out, starting in 2027. These are reports of what officials have said. No new tariff has been announced.",
        ],
      },
      {
        heading: "What your band means",
        paras: [
          "Electricity is priced by band. Band A customers on most distribution companies pay ₦209.50 per kilowatt-hour, the rate set in July 2024. Bands B to E pay less per unit but are promised fewer hours of supply a day.",
          "Your band is set by your distribution company, not by Nolgic. Check it on your bill or with your distribution company before you decide how much to load.",
        ],
      },
      {
        heading: "Buy an electricity token on Nolgic",
        paras: [
          "Choose electricity, pick your distribution company and enter your meter number. Check the customer name that appears against the meter before you go on. Electricity carries a small Nolgic service fee, shown before you pay.",
          "Pay from your Nolgic wallet, or by card, bank transfer or USSD. If a bill fails after you pay, the money comes back to your wallet automatically.",
        ],
      },
    ],
  },
  {
    slug: "bill-checklist-before-the-new-year-2027",
    title: "A bill checklist before the New Year: DStv, electricity, data and exam PINs",
    description: "Renew what runs out in January first. A short checklist for DStv, electricity, data and exam PINs before the holiday period, with the name check before you pay.",
    date: "2026-12-14",
    sections: [
      {
        heading: "Why now",
        paras: [
          "Nigerians abroad sent $3.8bn home through formal channels in the first seven months of 2026, a 50.2 per cent increase, according to Leadership. Many of those transfers pay for bills, school fees and rent.",
          "If you are sending money home or paying for family, it is worth checking what runs out first before the holiday period.",
        ],
      },
      {
        heading: "What to check first",
        paras: [
          "Start with your TV subscription. Check when your DStv or GOtv package ends, and renew before it runs out so your channels are not cut off.",
          "Then check the electricity meter balance, the data bundle on each line and any exam PIN you will need in January. Buy the ones that run out first.",
        ],
      },
      {
        heading: "Pay for someone else",
        paras: [
          "To pay for a relative's decoder or meter, enter their smartcard, IUC or meter number, not yours. Check the name that comes up before you pay, because that name is the check.",
        ],
      },
      {
        heading: "Before you pay",
        paras: [
          "Check the number, the name and the total. A wallet payment has no card charge, so it usually costs less. Airtime and data have no Nolgic service fee. Electricity, TV and exam PINs carry a small fee, shown before you pay.",
        ],
      },
    ],
  },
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
    title: "How to buy airtime and data online in Nigeria, for MTN, Glo, Airtel and 9mobile",
    description: "Top up airtime or buy data for MTN, Glo, Airtel or 9mobile from your phone, in naira. Check the number first, because a delivered top-up cannot be reversed.",
    date: "2026-11-17",
    sections: [
          {
            heading: "Before you start",
            paras: [
              "Have the phone number that should receive the top-up. Airtime and data do not check the account name, so the number you type is the number that gets credited.",
              "Know your network: MTN, Glo, Airtel or 9mobile. Data is sold per network, so a bundle bought on one network is not credited to a number on another.",
            ],
          },
          {
            heading: "Steps",
            paras: [
              "Open the airtime or data section on nolgic.com and pick your network.",
              "Enter the phone number, then the amount or data plan. Read the number back before you continue.",
              "Review the total in naira. Nolgic does not add a service fee to airtime or data.",
              "Pay from your Nolgic wallet, or by card, bank transfer or USSD on the secure payment page. Paying from your wallet avoids the card charge, so it is usually the cheapest option.",
            ],
          },
          {
            heading: "Choosing a data bundle",
            paras: [
              "Each data plan shows its size and how long it lasts. For a full guide to choosing one, read how to pick a data bundle online in Nigeria.",
            ],
          },
          {
            heading: "If something looks wrong",
            paras: [
              "If you enter the wrong number, a delivered top-up cannot be reversed, so check the number before you pay. If a payment does not go through, we refund you as described in our refund policy.",
            ],
          },
        ],
  },
  {
    slug: "pay-someone-else-s-bill-from-abroad",
    title: "How to pay a Nigerian bill for family from abroad with Pay for Me",
    description: "Ask a relative in Nigeria to send you a Pay for Me link. Check each bill and its total, pay in naira from abroad, and see exactly where it goes.",
    date: "2026-11-17",
    sections: [
          {
            heading: "When this helps",
            paras: [
              "Many people in the diaspora pay electricity, TV or airtime for relatives at home. Often the person at home knows which bill is due, but cannot pay it from their own account. Pay for Me lets them choose what needs paying, then you pay it from wherever you are.",
            ],
          },
          {
            heading: "How it works",
            paras: [
              "The person in Nigeria creates a Pay for Me request on nolgic.com and adds each bill they need paid: the electricity meter, the TV smartcard, or the airtime number.",
              "They share the link with you, and you open it on your phone or computer.",
              "You check each bill and its total in naira, then pay. Nolgic pays each bill to the meter, smartcard or phone number the request lists.",
            ],
          },
          {
            heading: "Check before you pay",
            paras: [
              "Make sure the meter, smartcard or phone number on the request is the right one. Ask the person at home to confirm it if you are unsure.",
              "Once a bill has been delivered to that number, it cannot be reversed. This is why the check matters more than the speed.",
            ],
          },
          {
            heading: "If a payment does not go through",
            paras: [
              "If a payment fails, we refund you as described in our refund policy. For what to do next, read what to do if a bill payment fails on Nolgic.",
            ],
          },
        ],
  },
  {
    slug: "how-to-pay-electricity-bill-online-nigeria",
    title: "How to pay prepaid electricity online in Nigeria, step by step",
    description: "Pay prepaid electricity from your phone in naira. Confirm the meter number and the account name before you pay, so the token goes to the right meter.",
    date: "2026-11-17",
    sections: [
          {
            heading: "What you need",
            paras: [
              "Your meter number, printed on the meter and on past receipts. Check that it is the meter for the property you are paying for.",
            ],
          },
          {
            heading: "Steps",
            paras: [
              "Open the electricity section on nolgic.com and enter your meter number. Where the provider supports it, Nolgic shows the account name linked to that meter. Confirm it before you continue.",
              "Enter the amount you want to buy. The total shown includes a small Nolgic service fee, so check it before you pay.",
              "Pay from your Nolgic wallet, or by card, bank transfer or USSD on the secure payment page. Paying from your wallet avoids the card charge. Your token is sent for delivery to the meter you confirmed.",
            ],
          },
          {
            heading: "If the account name does not match",
            paras: [
              "Stop and check the meter number before you pay. A token that has been delivered to a meter cannot be moved to a different one.",
              "If your electricity was poor and you think you are owed a credit, read power supply credits: how to check if your DisCo owes you a refund.",
            ],
          },
          {
            heading: "Before you pay",
            paras: [
              "Once a token has been delivered to the meter you confirmed, it cannot be moved. Check the meter number, the account name and the amount, in that order.",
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
