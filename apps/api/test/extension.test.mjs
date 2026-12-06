import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { accountsFile, readAccounts, setAccountPassword } from "../dist/accounts.js";
import { joinWithInvite, makeInvite } from "../dist/invites.js";
import { logInAs, scratch, serve } from "./serve.mjs";

// The browser extension's key: made, shown once, revoked in Settings with the session cookie; and what the key
// opens — the points and timed rewards of its own account's board, and buying minutes of one — and nothing else.

const PASSWORD = "owner-password";

async function install(t) {
  const { root, onClose } = scratch(t, "board-extension-");
  assert.equal(setAccountPassword(root, "daniel", PASSWORD), "created");
  const call = await serve(root, onClose);
  const owner = (await logInAs(call, "daniel", PASSWORD)).cookie;
  // Points to spend and a shop, straight on the board: one big ticked task, a timed reward and a plain one.
  const [account] = readAccounts(root);
  const { store, events } = call.boards.get(account);
  const daily = store.seedSection("Daily", "#888888", [{ type: "checkbox" }], "tasks", "day");
  store.setDone(store.createTask({ sectionId: daily.id, type: "checkbox", text: "Work", points: 10_000 }).id, true);
  const shelf = store.createShopSection({ name: "Leisure", color: "#888888" });
  const video = store.createReward({ shopSectionId: shelf.id, name: "Videos", emoji: "📺", cost: 3000, kind: "repeatable", timed: true });
  const film = store.createReward({ shopSectionId: shelf.id, name: "A film", emoji: "🎬", cost: 2000, kind: "repeatable" });
  const withKey = (key) => ({ headers: { authorization: `Bearer ${key}` } });
  return { root, call, owner, store, events, video, film, withKey };
}

test("a key is shown once, kept only as a hash, and replaced by the next one", async (t) => {
  const { root, call, owner, withKey } = await install(t);
  assert.equal((await call("/api/extension-key", { cookie: owner })).json, null);

  const made = await call("/api/extension-key", { cookie: owner, method: "POST" });
  assert.equal(made.status, 201);
  assert.match(made.json.key, /^[0-9a-f-]{36}\.[A-Za-z0-9_-]{43}$/);
  assert.deepEqual((await call("/api/extension-key", { cookie: owner })).json, { createdAt: made.json.createdAt });
  assert.ok(!readFileSync(accountsFile(root), "utf8").includes(made.json.key.split(".")[1]), "the secret never touches the disk");

  const next = await call("/api/extension-key", { cookie: owner, method: "POST" });
  assert.equal((await call("/api/extension/shop", withKey(made.json.key))).status, 401, "a new key revokes the old one");
  assert.equal((await call("/api/extension/shop", withKey(next.json.key))).status, 200);
});

test("the key reads the points and the timed rewards, and buys minutes of one", async (t) => {
  const { call, owner, store, events, video, withKey } = await install(t);
  const { key } = (await call("/api/extension-key", { cookie: owner, method: "POST" })).json;

  const shop = await call("/api/extension/shop", withKey(key));
  assert.deepEqual(shop.json, { balance: 10_000, rewards: [{ id: video.id, name: "Videos", emoji: "📺", hourly: 3000 }] }, "only the timed one");

  const buy = (minutes, idem) =>
    call(`/api/extension/rewards/${video.id}/purchase`, {
      method: "POST",
      body: { minutes },
      headers: { ...withKey(key).headers, ...(idem ? { "idempotency-key": idem } : {}) },
    });
  const bought = await buy(18, "visit-1");
  assert.equal(bought.status, 200);
  assert.deepEqual(bought.json, { spent: 900, balance: 9100 }, "3% an hour × 18 minutes");
  assert.equal((await buy(18, "visit-1")).json.balance, 9100, "a retried bill is paid once");
  assert.equal(store.getShop().spent, 900);
  const [purchase] = events.readAll().filter((e) => e.event.type === "RewardPurchased").map((e) => e.event);
  assert.equal(purchase.minutes, 18, "the board's own timed purchase, minutes and all");

  assert.equal((await buy(0)).status, 400);
  assert.equal((await buy(100_000)).status, 400, "no more than there are points for");
});

test("the key opens nothing else, and a cookie never stands in for it", async (t) => {
  const { call, owner, film, withKey } = await install(t);
  const { key } = (await call("/api/extension-key", { cookie: owner, method: "POST" })).json;

  assert.equal((await call(`/api/extension/rewards/${film.id}/purchase`, { method: "POST", body: { minutes: 5 }, ...withKey(key) })).status, 404);
  assert.equal((await call("/api/tasks", withKey(key))).status, 401, "the board's own routes still want the cookie");
  assert.equal((await call("/api/extension/shop", { cookie: owner })).status, 401);
  for (const bad of [`${key}x`, key.split(".")[1], "nonsense", ""]) {
    assert.equal((await call("/api/extension/shop", withKey(bad))).status, 401);
  }
  assert.equal((await call("/api/extension-key", { method: "POST" })).status, 401, "making one needs a session");
});

test("revoking stops the key at once, and each account's key opens only its own board", async (t) => {
  const { root, call, owner, withKey } = await install(t);
  const { key } = (await call("/api/extension-key", { cookie: owner, method: "POST" })).json;

  const [ownerAccount] = readAccounts(root);
  const { code } = makeInvite(root, ownerAccount);
  joinWithInvite(root, code, "Maya", "friend-password");
  const maya = (await logInAs(call, "maya", "friend-password")).cookie;
  const mayaKey = (await call("/api/extension-key", { cookie: maya, method: "POST" })).json.key;
  assert.deepEqual((await call("/api/extension/shop", withKey(mayaKey))).json, { balance: 0, rewards: [] }, "her board, not his");

  assert.equal((await call("/api/extension-key", { cookie: owner, method: "DELETE" })).status, 204);
  assert.equal((await call("/api/extension/shop", withKey(key))).status, 401);
  assert.equal((await call("/api/extension/shop", withKey(mayaKey))).status, 200, "hers still works");
  assert.equal((await call("/api/extension-key", { cookie: owner })).json, null);
  assert.equal((await call("/api/extension-key", { cookie: owner, method: "DELETE" })).status, 404);
});
