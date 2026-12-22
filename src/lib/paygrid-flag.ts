// Safe to import in the browser (no server code). NEXT_PUBLIC_PAYGRID_TRANSFER=1 shows "Pay by bank transfer".
// The server also needs PAYGRID_SECRET_KEY, so the flag alone can never send a customer to a dead end.
export const paygridTransferOn = () => (process.env.NEXT_PUBLIC_PAYGRID_TRANSFER ?? "").trim() === "1";
