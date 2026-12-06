import { z } from "zod";

// What the extension keeps, all of it in Firefox's own storage for the extension (`storage.local`): nothing is
// ever sent anywhere but the owner's own board, and only once its address and key are set.
//
// Every read goes through a schema with defaults, so a missing or older shape never breaks the extension —
// it reads as the default instead.

export const Settings = z.object({
  // Where the board is ("https://board.example.com"), and the key made in its Settings. Empty: not connected,
  // and the pretend balance stands in.
  server: z.string().default(""),
  key: z.string().default(""),
  // The timed reward the minutes are bought as — the owner's own data, so no site is ever named on the board.
  rewardId: z.string().default(""),
  // How long Watch stays locked at the door (owner: "make me wait a couple of seconds").
  waitSeconds: z.number().int().min(0).max(60).default(3),
  // Until it's connected: points to spend, and what a minute costs, both in thousandths of a percent.
  pretendBalance: z.number().int().default(4200),
  pretendPerMinute: z.number().int().positive().default(50),
});
export type Settings = z.infer<typeof Settings>;

export const connected = (s: Settings) => s.server !== "" && s.key !== "" && s.rewardId !== "";

// A video saved for later: the extension's own list, never YouTube's Watch later.
export const SavedVideo = z.object({
  id: z.string(),
  // A Short opens in YouTube's Shorts player; anything else on the watch page.
  short: z.boolean().default(false),
  title: z.string(),
  channel: z.string().default(""),
  savedAt: z.number(),
});
export type SavedVideo = z.infer<typeof SavedVideo>;

// One visit to YouTube in one tab: from the first Watch to the tab closing or leaving the site. Time counts
// only while a video plays in the tab in front, and it's kept as timestamps rather than a running timer, so
// Firefox putting the background page to sleep loses nothing.
export const Visit = z.object({
  id: z.string(),
  tabId: z.number(),
  startedAt: z.number(),
  // The time counted before the stretch that's playing now (if one is).
  watchedMs: z.number(),
  playingSince: z.number().nullable(),
  // The last moment the tab was heard from — the end of the last stretch when Firefox closed mid-video.
  lastSeen: z.number(),
});
export type Visit = z.infer<typeof Visit>;

// A visit's bill, once it's been paid (or tried): what the bill page plays, and what the popup's "today" adds up.
export const Bill = z.object({
  id: z.string(),
  at: z.number(),
  minutes: z.number().int(),
  spent: z.number().int(),
  // The points before and after it — the bill page drains from one to the other.
  before: z.number().int(),
  after: z.number().int(),
  // Why it wasn't taken, when it wasn't: still to be sent (the board couldn't be reached), or refused for good.
  problem: z.enum(["unreachable", "refused"]).optional(),
  // A bill still to be sent: the reward and the visit's id, which the board uses to pay it only once.
  pending: z.object({ rewardId: z.string(), visitId: z.string() }).optional(),
});
export type Bill = z.infer<typeof Bill>;

const Stored = z.object({
  settings: Settings.default({}),
  saved: z.array(SavedVideo).default([]),
  visits: z.array(Visit).default([]),
  bills: z.array(Bill).default([]),
});
type Stored = z.infer<typeof Stored>;
type Key = keyof Stored;

async function read<K extends Key>(key: K): Promise<Stored[K]> {
  const raw = await browser.storage.local.get(key);
  const parsed = Stored.shape[key].safeParse(raw[key]);
  // A shape this version can't read is treated as nothing kept, rather than breaking every page.
  return (parsed.success ? parsed.data : Stored.shape[key].parse(undefined)) as Stored[K];
}

const write = <K extends Key>(key: K, value: Stored[K]) => browser.storage.local.set({ [key]: value });

export const getSettings = () => read("settings");
export const setSettings = (settings: Settings) => write("settings", settings);

export const getSaved = () => read("saved");
export const setSaved = (saved: SavedVideo[]) => write("saved", saved);

export const getVisits = () => read("visits");
export const setVisits = (visits: Visit[]) => write("visits", visits);

// The last two weeks of bills is plenty for "today" and for a bill page opened late.
const BILLS_KEPT_MS = 14 * 24 * 60 * 60 * 1000;
export const getBills = () => read("bills");
export const setBills = (bills: Bill[]) => write("bills", bills.filter((b) => b.pending || b.at > Date.now() - BILLS_KEPT_MS));

/** Calls `onChange` whenever one of `keys` changes, from any page. */
export function watch(keys: Key[], onChange: () => void): void {
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && keys.some((k) => k in changes)) onChange();
  });
}
