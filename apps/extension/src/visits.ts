import type { Visit } from "./store";

// A visit's clock, as plain functions of timestamps: time counts only while a video plays in the tab in front,
// and nothing here keeps a timer running, so the background page sleeping in between loses nothing.

export function startVisit(id: string, tabId: number, now: number): Visit {
  return { id, tabId, startedAt: now, watchedMs: 0, playingSince: null, lastSeen: now };
}

/** The time a visit has counted, up to `now`. */
export function watchedMs(visit: Visit, now: number): number {
  return visit.watchedMs + (visit.playingSince === null ? 0 : Math.max(0, now - visit.playingSince));
}

/** The visit once its tab says a video is (or isn't) playing in front. Saying the same again changes nothing
 *  but when it was last heard from. */
export function setPlaying(visit: Visit, playing: boolean, now: number): Visit {
  if (playing && visit.playingSince === null) return { ...visit, playingSince: now, lastSeen: now };
  if (!playing && visit.playingSince !== null) return { ...visit, watchedMs: watchedMs(visit, now), playingSince: null, lastSeen: now };
  return { ...visit, lastSeen: now };
}

/** The time a visit ends with. A tab Firefox lost when it closed (it was open when the browser quit) counts only
 *  up to the last time it was heard from, never the hours the browser was shut. */
export function finalMs(visit: Visit, now: number, tabStillThere: boolean): number {
  return watchedMs(visit, tabStillThere ? now : Math.min(now, visit.lastSeen));
}
