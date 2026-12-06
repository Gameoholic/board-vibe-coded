import { minutesOn } from "@board/contracts";
import { pay, type Reading, readBoard } from "../board";
import type { Allowance, AnswerTo, Ask, DoorInfo, PopupInfo } from "../messages";
import { affordableMinutes, costOf } from "../money";
import { type Bill, connected, getBills, getSettings, getVisits, setBills, setVisits, type Visit, watch } from "../store";
import { finalMs, setPlaying, startVisit, watchedMs } from "../visits";

// The background page: the one place a visit's time is kept and its bill is paid. YouTube's tabs tell it when
// a video starts and stops; it ends a visit when its tab closes or leaves YouTube, pays for the whole minutes,
// and opens the bill. Firefox puts this page to sleep between messages, so everything it knows is in storage.

const MINUTE_MS = 60_000;
const onYouTube = (url: string) => /^https?:\/\/(www\.)?youtube\.com(\/|$)/.test(url);

// One change to the stored visits and bills at a time: two tabs' messages arriving together must not each
// write over the other's.
let queue: Promise<unknown> = Promise.resolve();
function serially<T>(work: () => Promise<T>): Promise<T> {
  const run = queue.then(work, work);
  queue = run.catch(() => undefined);
  return run;
}

// The board's points and price, read at most every half minute while videos start and stop — and afresh at
// the door, at a bill, and whenever the settings change.
const READING_TTL_MS = 30_000;
let cached: { at: number; reading: Reading } | null = null;
async function reading(fresh = false): Promise<Reading> {
  if (!fresh && cached && Date.now() - cached.at < READING_TTL_MS) return cached.reading;
  const result = await readBoard(await getSettings());
  cached = { at: Date.now(), reading: result };
  return result;
}
watch(["settings"], () => {
  cached = null;
});

function allowance(visit: Visit, r: Reading, now: number): Allowance {
  if ("problem" in r) return { leftMs: null };
  return { leftMs: affordableMinutes(r.balance, r.hourly) * MINUTE_MS - watchedMs(visit, now) };
}

async function door(tabId: number): Promise<DoorInfo> {
  void serially(retryPending);
  const s = await getSettings();
  const r = await reading(true);
  const base = { waitSeconds: s.waitSeconds, pretend: !connected(s) };
  if ("problem" in r) return { ...base, available: null, hourly: null, problem: r.problem };
  // What this visit has run up so far isn't paid yet, but it's spoken for.
  const visit = (await getVisits()).find((v) => v.tabId === tabId);
  const runUp = visit ? costOf(r.hourly, minutesOn(watchedMs(visit, Date.now()))) : 0;
  return { ...base, available: r.balance - runUp, hourly: r.hourly };
}

async function admit(tabId: number): Promise<Allowance> {
  const r = await reading(true);
  return serially(async () => {
    const now = Date.now();
    const visits = await getVisits();
    let visit = visits.find((v) => v.tabId === tabId);
    if (!visit) {
      visit = startVisit(crypto.randomUUID(), tabId, now);
      await setVisits([...visits, visit]);
    }
    return allowance(visit, r, now);
  });
}

async function playing(tabId: number, isPlaying: boolean): Promise<Allowance> {
  const r = await reading();
  return serially(async () => {
    const now = Date.now();
    const visits = await getVisits();
    const visit = visits.find((v) => v.tabId === tabId);
    // Nothing plays without going through the door first; a tab that says so anyway isn't on a visit.
    if (!visit) return { leftMs: null };
    const next = setPlaying(visit, isPlaying, now);
    await setVisits(visits.map((v) => (v === visit ? next : v)));
    return allowance(next, r, now);
  });
}

/** Ends a tab's visit: pays its whole minutes and opens the bill. `tabStillThere` is false for a tab from
 *  before Firefox last closed, which counts only up to when it was last heard from. */
function end(tabId: number, tabStillThere: boolean): Promise<void> {
  return serially(async () => {
    const visits = await getVisits();
    const visit = visits.find((v) => v.tabId === tabId);
    if (!visit) return;
    await setVisits(visits.filter((v) => v !== visit));
    const minutes = minutesOn(finalMs(visit, Date.now(), tabStillThere));
    // Under a minute is nothing to pay for (the shop's own rule), so there's no bill either.
    if (minutes < 1) return;

    const s = await getSettings();
    const paid = await pay(s, minutes, visit.id);
    cached = null;
    const bill: Bill =
      "problem" in paid
        ? {
            id: visit.id,
            at: Date.now(),
            minutes,
            spent: 0,
            before: 0,
            after: 0,
            problem: paid.problem,
            ...(paid.problem === "unreachable" ? { pending: { rewardId: s.rewardId, visitId: visit.id } } : {}),
          }
        : { id: visit.id, at: Date.now(), minutes, spent: paid.spent, before: paid.balance + paid.spent, after: paid.balance };
    await setBills([...(await getBills()), bill]);
    await browser.tabs.create({ url: browser.runtime.getURL(`bill.html?id=${encodeURIComponent(bill.id)}`), active: true });
  });
}

// Bills the board couldn't be reached for, sent again whenever there's a chance: the door, and Firefox starting.
// The visit's id goes with each, so the board pays it once however many times it's sent.
async function retryPending(): Promise<void> {
  const bills = await getBills();
  if (!bills.some((b) => b.pending)) return;
  const s = await getSettings();
  const settled: Bill[] = [];
  for (const bill of bills) {
    if (!bill.pending) {
      settled.push(bill);
      continue;
    }
    const paid = await pay(s, bill.minutes, bill.pending.visitId, bill.pending.rewardId);
    if ("problem" in paid && paid.problem === "unreachable") settled.push(bill);
    else if ("problem" in paid) settled.push({ ...bill, pending: undefined, problem: "refused" });
    else settled.push({ id: bill.id, at: bill.at, minutes: bill.minutes, spent: paid.spent, before: paid.balance + paid.spent, after: paid.balance });
  }
  await setBills(settled);
  cached = null;
}

async function popup(tabId: number | null): Promise<PopupInfo> {
  const s = await getSettings();
  const r = await reading(true);
  const now = Date.now();
  const visit = tabId === null ? undefined : (await getVisits()).find((v) => v.tabId === tabId);
  const startOfToday = new Date(now).setHours(0, 0, 0, 0);
  const today = (await getBills()).filter((b) => b.at >= startOfToday && !b.problem);
  const base = { pretend: !connected(s), today: { visits: today.length, spent: today.reduce((sum, b) => sum + b.spent, 0) } };
  if ("problem" in r) return { ...base, balance: null, hourly: null, problem: r.problem, visit: null };
  const minutes = visit ? minutesOn(watchedMs(visit, now)) : 0;
  return { ...base, balance: r.balance, hourly: r.hourly, visit: visit ? { minutes, cost: costOf(r.hourly, minutes) } : null };
}

async function answer(message: Ask, tabId: number | null): Promise<AnswerTo<Ask>> {
  switch (message.type) {
    case "door":
      return tabId === null ? Promise.reject(new Error("not from a tab")) : door(tabId);
    case "admit":
      return tabId === null ? Promise.reject(new Error("not from a tab")) : admit(tabId);
    case "playing":
      return tabId === null ? { leftMs: null } : playing(tabId, message.playing);
    case "popup":
      return popup(message.tabId);
    case "bill":
      return (await getBills()).find((b) => b.id === message.id) ?? null;
  }
}

browser.runtime.onMessage.addListener((message, sender) => answer(message as Ask, sender.tab?.id ?? null));

browser.tabs.onRemoved.addListener((tabId) => void end(tabId, true));
browser.tabs.onUpdated.addListener((tabId, change) => {
  if (change.url && !onYouTube(change.url)) void end(tabId, true);
});

// Firefox numbers its tabs afresh each time it starts, so every visit kept from before is over — and counts
// only up to when its tab was last heard from.
browser.runtime.onStartup.addListener(() => {
  void (async () => {
    for (const visit of await getVisits()) await end(visit.tabId, false);
    await serially(retryPending);
  })();
});

// Woken for any reason: a visit whose tab has gone without a word (closed while this page was being reloaded)
// is over too.
void (async () => {
  for (const visit of await getVisits()) {
    const there = await browser.tabs.get(visit.tabId).then(
      () => true,
      () => false,
    );
    if (!there) await end(visit.tabId, false);
  }
})();
