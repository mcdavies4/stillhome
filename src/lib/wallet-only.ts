// Wallet-only naira payments. Off unless NEXT_PUBLIC_WALLET_ONLY=1.
// When on, naira bills can only be paid from the signed-in customer's Nolgic wallet:
// card and bank-transfer checkouts are refused by the server and hidden on the bill page.
// Existing orders, refunds and webhooks are not affected.
export const walletOnly = () => process.env.NEXT_PUBLIC_WALLET_ONLY === "1";

// Bank-transfer-only funding. Off unless NEXT_PUBLIC_BANK_FUNDING_ONLY=1.
// When on, the wallet is funded only by bank transfer to the customer's own account number (BIA):
// card top-ups are refused by the server and hidden on the account page.
export const bankFundingOnly = () => process.env.NEXT_PUBLIC_BANK_FUNDING_ONLY === "1";

// Message for any path that would start a new card payment while wallet-only is on.
export const WALLET_ONLY_MESSAGE = "Pay from your Nolgic wallet. Card payments are paused for this service.";
