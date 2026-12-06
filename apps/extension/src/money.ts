import { listPrice, payout } from "@board/contracts";

// Prices the way the board prices a timed reward (`listPrice` over its cost for an hour, rounded once by
// `payout`), so what the door shows and what the pretend balance is charged match what the board would take.
// Points are thousandths of a percent, as everywhere on the board.

const MINUTES_PER_HOUR = 60;

/** What `minutes` come to at `hourly` (the reward's price for an hour, its modifiers already applied). */
export function costOf(hourly: number, minutes: number): number {
  return payout(listPrice({ cost: hourly, timed: true }, minutes), []);
}

/** What a minute costs at `hourly`, unrounded — for showing, never for charging. */
export const perMinute = (hourly: number) => hourly / MINUTES_PER_HOUR;

/** The most whole minutes `available` points pay for at `hourly`. */
export function affordableMinutes(available: number, hourly: number): number {
  if (hourly <= 0) return Number.POSITIVE_INFINITY;
  if (available <= 0) return 0;
  let minutes = Math.floor((available * MINUTES_PER_HOUR) / hourly);
  // The half-up rounding can tip the last minute either way; settle on the real most.
  while (minutes > 0 && costOf(hourly, minutes) > available) minutes--;
  while (costOf(hourly, minutes + 1) <= available) minutes++;
  return minutes;
}
