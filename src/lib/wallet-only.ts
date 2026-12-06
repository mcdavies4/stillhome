// Wallet-only naira payments. Off unless NEXT_PUBLIC_WALLET_ONLY=1.
// When on, naira bills can only be paid from the signed-in customer's Nolgic wallet:
// card and bank-transfer checkouts are refused by the server and hidden on the bill page.
// Existing orders, refunds and webhooks are not affected.
export const walletOnly = () => process.env.NEXT_PUBLIC_WALLET_ONLY === "1";
