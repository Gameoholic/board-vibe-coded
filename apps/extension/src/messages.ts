import type { Problem } from "./board";
import type { Bill } from "./store";

// What YouTube's tabs and the extension's pages ask the background page, and what each answer is. The
// background page is the one place a visit's time and its bill are kept.

/** What the door shows: the points free to spend (after what this visit has run up so far) and what an hour
 *  costs — null when the board couldn't say. */
export interface DoorInfo {
  available: number | null;
  hourly: number | null;
  waitSeconds: number;
  pretend: boolean;
  problem?: Problem;
}

/** How much longer this visit can watch before its points run out: null when there's no telling (the board
 *  couldn't be reached), and the visit is let through to be paid once it can be. */
export interface Allowance {
  leftMs: number | null;
}

export interface PopupInfo {
  balance: number | null;
  hourly: number | null;
  pretend: boolean;
  problem?: Problem;
  visit: { minutes: number; cost: number } | null;
  today: { visits: number; spent: number };
}

interface Asks {
  door: { ask: { type: "door" }; answer: DoorInfo };
  admit: { ask: { type: "admit" }; answer: Allowance };
  playing: { ask: { type: "playing"; playing: boolean }; answer: Allowance };
  popup: { ask: { type: "popup"; tabId: number | null }; answer: PopupInfo };
  bill: { ask: { type: "bill"; id: string }; answer: Bill | null };
}

export type Ask = Asks[keyof Asks]["ask"];
export type AnswerTo<A extends Ask> = Asks[A["type"]]["answer"];

/** Asks the background page, typed by what's asked. */
export const ask = <A extends Ask>(message: A) => browser.runtime.sendMessage(message) as Promise<AnswerTo<A>>;
