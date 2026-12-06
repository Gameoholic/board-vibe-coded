import { ExtensionPurchase, ExtensionShop } from "@board/contracts";
import { costOf } from "./money";
import { connected, type Settings, setSettings } from "./store";

// The board, as the extension sees it: the points there are and what an hour of videos costs, and paying a
// visit's minutes. Connected, that's the owner's own board through its extension key; until then, a pretend
// balance kept in the extension, priced by the same rule.

export type Problem =
  // The board didn't answer (offline, wrong address): a bill waits and is sent later.
  | "unreachable"
  // The board answered no: a key that doesn't work, a reward that's gone, not enough points.
  | "refused";

export type Reading = { balance: number; hourly: number } | { problem: Problem };
export type Payment = { spent: number; balance: number } | { problem: Problem };

type Address = Pick<Settings, "server" | "key">;

/** The board's address as typed, cut down to its origin ("https://board.example.com"), or null when it isn't one. */
export function boardOrigin(server: string): string | null {
  try {
    const url = new URL(server.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url.origin : null;
  } catch {
    return null;
  }
}

const API = (s: Address, path: string) => `${boardOrigin(s.server) ?? s.server}/api/extension${path}`;

// Never the board's own cookie, even if this browser is logged in to it: the key is the extension's only way in.
const request = (s: Address, path: string, init: RequestInit = {}) =>
  fetch(API(s, path), {
    ...init,
    credentials: "omit",
    headers: { authorization: `Bearer ${s.key}`, ...(init.body ? { "content-type": "application/json" } : {}), ...init.headers },
  });

/** The board's timed rewards, for picking which one the extension charges (Settings). */
export async function readShop(s: Address): Promise<ExtensionShop | { problem: Problem }> {
  let res: Response;
  try {
    res = await request(s, "/shop");
  } catch {
    return { problem: "unreachable" };
  }
  if (!res.ok) return { problem: "refused" };
  return ExtensionShop.parse(await res.json());
}

/** The points there are, and what an hour of the chosen reward costs now. */
export async function readBoard(s: Settings): Promise<Reading> {
  if (!connected(s)) return { balance: s.pretendBalance, hourly: s.pretendPerMinute * 60 };
  const shop = await readShop(s);
  if ("problem" in shop) return shop;
  const reward = shop.rewards.find((r) => r.id === s.rewardId);
  return reward ? { balance: shop.balance, hourly: reward.hourly } : { problem: "refused" };
}

/** Pays for `minutes` of a visit. `visitId` makes a retried bill one purchase on the board, never two. */
export async function pay(s: Settings, minutes: number, visitId: string, rewardId = s.rewardId): Promise<Payment> {
  if (!connected(s)) {
    const spent = costOf(s.pretendPerMinute * 60, minutes);
    const balance = s.pretendBalance - spent;
    await setSettings({ ...s, pretendBalance: balance });
    return { spent, balance };
  }
  let res: Response;
  try {
    res = await request(s, `/rewards/${encodeURIComponent(rewardId)}/purchase`, {
      method: "POST",
      headers: { "idempotency-key": visitId },
      body: JSON.stringify({ minutes }),
    });
  } catch {
    return { problem: "unreachable" };
  }
  // A server error is worth trying again; a no from the board isn't.
  if (res.status >= 500) return { problem: "unreachable" };
  if (!res.ok) return { problem: "refused" };
  return ExtensionPurchase.parse(await res.json());
}
