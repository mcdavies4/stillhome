// Customer wallet PIN. A 4-digit PIN confirms every wallet purchase.
// Stored as a salted scrypt hash; 5 wrong tries lock it for 15 minutes.

import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "crypto";
import { promisify } from "util";
import { supabaseAdmin } from "@/lib/supabase";

const scrypt = promisify(scryptCb) as (pw: string, salt: string, keylen: number) => Promise<Buffer>;

export const PIN_MAX_TRIES = 5;
export const PIN_LOCK_MINUTES = 15;

export const isValidPin = (pin: string) => /^\d{4}$/.test(pin);

async function hashPin(pin: string, salt: string): Promise<string> {
  return (await scrypt(pin, salt, 32)).toString("hex");
}

export async function hasWalletPin(email: string): Promise<boolean> {
  const { data } = await supabaseAdmin().from("wallet_pins").select("email").eq("email", email).maybeSingle();
  return !!data;
}

/** Sets (or changes) the PIN. Changing it needs the current PIN when one already exists. */
export async function setWalletPin(email: string, pin: string, currentPin?: string): Promise<"set" | "wrong_current" | "locked"> {
  if (!isValidPin(pin)) throw new Error("PIN must be 4 digits");
  const db = supabaseAdmin();
  const { data: row } = await db.from("wallet_pins").select("*").eq("email", email).maybeSingle();
  if (row) {
    if (row.locked_until && new Date(row.locked_until).getTime() > Date.now()) return "locked";
    if (!currentPin || !(await checkPinRow(row, currentPin, email))) return "wrong_current";
  }
  const salt = randomBytes(16).toString("hex");
  const pin_hash = await hashPin(pin, salt);
  const { error } = await db.from("wallet_pins").upsert({
    email, pin_hash, pin_salt: salt, wrong_tries: 0, locked_until: null, updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(`Could not save PIN: ${error.message}`);
  return "set";
}

async function checkPinRow(row: any, pin: string, email: string): Promise<boolean> {
  const db = supabaseAdmin();
  const got = Buffer.from(await hashPin(pin, row.pin_salt), "hex");
  const want = Buffer.from(row.pin_hash, "hex");
  const ok = got.length === want.length && timingSafeEqual(got, want);
  if (ok) {
    if (row.wrong_tries) await db.from("wallet_pins").update({ wrong_tries: 0, locked_until: null }).eq("email", email);
    return true;
  }
  const tries = (row.wrong_tries ?? 0) + 1;
  const lock = tries >= PIN_MAX_TRIES ? new Date(Date.now() + PIN_LOCK_MINUTES * 60_000).toISOString() : null;
  await db.from("wallet_pins").update({ wrong_tries: lock ? 0 : tries, locked_until: lock }).eq("email", email);
  return false;
}

/** Checks the PIN before a purchase. Returns "ok", "wrong", "locked" or "not_set". */
export async function verifyWalletPin(email: string, pin: string): Promise<"ok" | "wrong" | "locked" | "not_set"> {
  if (!isValidPin(pin)) return "wrong";
  const { data: row } = await supabaseAdmin().from("wallet_pins").select("*").eq("email", email).maybeSingle();
  if (!row) return "not_set";
  if (row.locked_until && new Date(row.locked_until).getTime() > Date.now()) return "locked";
  return (await checkPinRow(row, pin, email)) ? "ok" : "wrong";
}

// Reset a forgotten PIN. Only call after the customer has proved they own the email (emailed code).
export async function resetWalletPin(email: string, pin: string): Promise<"set"> {
  if (!isValidPin(pin)) throw new Error("PIN must be 4 digits");
  const salt = randomBytes(16).toString("hex");
  const pin_hash = await hashPin(pin, salt);
  const { error } = await supabaseAdmin().from("wallet_pins").upsert({
    email, pin_hash, pin_salt: salt, wrong_tries: 0, locked_until: null, updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(`Could not save PIN: ${error.message}`);
  return "set";
}
