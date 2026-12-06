// Sandbox check for BIA CONNECT. Run with:
//   BIA_SECRET_KEY=bconv_test_sk_... BIA_MID=MID-928-... node scripts/bia-sandbox-check.mjs
// Optional: BIA_TEST_BVN=<11-digit sandbox BVN> to also create one test virtual account.
// Never run with a bconv_live_ key here.

const KEY = (process.env.BIA_SECRET_KEY ?? "").trim();
const MID = (process.env.BIA_MID ?? "").trim();
const BASE = "https://api.bia.com.ng";

if (!KEY.startsWith("bconv_test_sk_")) {
  console.error("Refusing to run: BIA_SECRET_KEY must be a bconv_test_sk_ key.");
  process.exit(1);
}
if (!MID) {
  console.error("BIA_MID is not set.");
  process.exit(1);
}

const headers = { Authorization: `Bearer ${KEY}`, "X-Bia-Mid": MID, "Content-Type": "application/json" };

async function call(label, method, path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  console.log(`\n== ${label}: HTTP ${res.status}`);
  console.log(text.slice(0, 600));
  return res.ok ? JSON.parse(text) : null;
}

await call("Bank list", "GET", "/api/v1/lookup/banks");

await call("Account name lookup (free)", "POST", "/api/v1/lookup/account", { accountNumber: "0123456789", bankCode: "000014" });

if (process.env.BIA_TEST_TRANSFER === "1") {
  await call("Test transfer (sandbox mock)", "POST", "/api/v1/transfers", {
    amount: 100,
    recipientBankCode: "000014",
    recipientAccountNumber: "0123456789",
    recipientAccountName: "Sandbox Test",
    narration: "sandbox test",
    reference: "sandbox-transfer-" + Date.now(),
  });
} else {
  console.log("\n(Set BIA_TEST_TRANSFER=1 to also test a sandbox transfer.)");
}

const bvn = (process.env.BIA_TEST_BVN ?? "").trim();
if (bvn) {
  await call("Create test virtual account", "POST", "/api/v1/virtual-accounts", {
    customerName: "Sandbox Test",
    customerEmail: "sandbox-test@example.com",
    customerPhone: "08022233344",
    identityType: "bvn",
    bvn,
    reference: `sandbox-${Date.now()}`,
  });
} else {
  console.log("\n(Set BIA_TEST_BVN to also test virtual account creation.)");
}
