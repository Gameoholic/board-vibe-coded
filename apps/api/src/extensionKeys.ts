import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { ExtensionKeyInfo, NewExtensionKey } from "@board/contracts";
import { type Account, readAccounts, writeAccounts } from "./accounts.js";

// The key the browser extension signs in with. Made and revoked in Settings, one per account at a time, and
// never the account's password or its session cookie: a cookie meant for the board isn't lent to an add-on,
// and revoking the key never logs a device out.
//
// A key is `<account id>.<secret>`. The accounts file keeps only a SHA-256 of the secret, so the file alone
// can't be turned back into a working key. (A fast hash is enough: the secret is 256 random bits, not a
// password — the same reasoning as an invite link's code.)

const hashOf = (secret: string) => createHash("sha256").update(secret).digest("hex");

/** A new key for `account`, replacing (and so revoking) the one it had. The key is in the answer and nowhere else. */
export function makeExtensionKey(dir: string, account: Account, now = new Date()): NewExtensionKey {
  const secret = randomBytes(32).toString("base64url");
  const extensionKey = { hash: hashOf(secret), createdAt: now.toISOString() };
  updateAccount(dir, account.id, (a) => ({ ...a, extensionKey }));
  return { key: `${account.id}.${secret}`, createdAt: extensionKey.createdAt };
}

/** Whether `account` has a key, and since when. */
export function extensionKeyInfo(account: Account): ExtensionKeyInfo | null {
  return account.extensionKey ? { createdAt: account.extensionKey.createdAt } : null;
}

/** Stops `account`'s key working. False when it had none. */
export function revokeExtensionKey(dir: string, account: Account): boolean {
  if (!account.extensionKey) return false;
  updateAccount(dir, account.id, ({ extensionKey: _revoked, ...rest }) => rest);
  return true;
}

/** The account a key belongs to, or null when it belongs to none. */
export function accountOfExtensionKey(accounts: Account[], key: string | undefined): Account | null {
  if (!key) return null;
  const dot = key.indexOf(".");
  if (dot === -1) return null;
  const account = accounts.find((a) => a.id === key.slice(0, dot));
  if (!account?.extensionKey) return null;
  const expected = Buffer.from(account.extensionKey.hash, "hex");
  const actual = Buffer.from(hashOf(key.slice(dot + 1)), "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected) ? account : null;
}

function updateAccount(dir: string, id: string, change: (account: Account) => Account): void {
  const accounts = readAccounts(dir) ?? [];
  writeAccounts(dir, accounts.map((a) => (a.id === id ? change(a) : a)));
}
