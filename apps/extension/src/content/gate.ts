import { ask } from "../messages";
import type { Allowance } from "../messages";
import { Door, type DoorMode } from "./door";
import { isSaved, onSavedChange, toggleSaved } from "./saved";
import { anyPlaying, describePage, type Page, videos } from "./youtube";

// Between YouTube and its videos: every video opened stops at the door (autoplay's next one too — that's the
// slide this is for), Shorts once on the way in rather than at every swipe. Nothing plays while the door is up.
// Past it, the tab tells the background page whenever a video starts or stops playing in front, and stops at
// the door again, locked, when the points it has run out.

// A video that's been let through, by what opened it: a watch page's video id, or "shorts" for the whole run.
let admitted: string | null = null;
let page: Page = { kind: "other" };
let mode: DoorMode = "enter";
const door = new Door();

let reported: boolean | null = null;
let runsOut = 0;

const keyOf = (p: Page) => (p.kind === "watch" ? `watch:${p.id}` : p.kind === "short" ? "shorts" : null);

function pauseAll(): void {
  for (const video of videos()) if (!video.paused) video.pause();
}

/** Tells the background page when a video starts or stops playing here, in front, past the door. */
function report(): void {
  const playing = !door.open && document.visibilityState === "visible" && anyPlaying();
  if (playing === reported) return;
  reported = playing;
  void ask({ type: "playing", playing }).then(applyAllowance, () => undefined);
}

// Stops at the door, locked, the moment the points this visit has run out.
function applyAllowance({ leftMs }: Allowance): void {
  window.clearTimeout(runsOut);
  if (leftMs === null || !reported) return;
  if (leftMs <= 0) spent();
  else runsOut = window.setTimeout(spent, leftMs);
}

function spent(): void {
  mode = "spent";
  admitted = null;
  void openDoor();
}

async function openDoor(): Promise<void> {
  pauseAll();
  const shown = { mode, saved: currentSaved(), onWatch: watch, onSave: save, onNotNow: notNow };
  door.show({ ...shown, info: null });
  report();
  const opening = page;
  const info = await ask({ type: "door" }).catch(() => null);
  // Still the same page, and still waiting at the door.
  if (opening !== page || !door.open) return;
  door.show({ ...shown, saved: currentSaved(), info: info ?? { available: null, hourly: null, waitSeconds: 0, pretend: false, problem: "unreachable" } });
}

function currentSaved(): boolean {
  return page.kind === "watch" || page.kind === "short" ? isSaved(page.id) : false;
}

async function watch(): Promise<void> {
  const allowance = await ask({ type: "admit" }).catch((): Allowance => ({ leftMs: null }));
  if (allowance.leftMs !== null && allowance.leftMs <= 0) {
    spent();
    return;
  }
  admitted = keyOf(page);
  mode = "enter";
  door.hide();
  const main = videos().find((v) => v.readyState > 0) ?? videos()[0];
  void main?.play().catch(() => undefined);
  report();
}

function save(): void {
  if (page.kind !== "watch" && page.kind !== "short") return;
  void toggleSaved({ id: page.id, short: page.kind === "short", ...describePage() });
}

// Back where it came from, or to YouTube's home when it was opened straight from a link.
function notNow(): void {
  mode = "enter";
  if (history.length > 1) history.back();
  else location.assign("/");
}

/** The page changed: a video not let through yet stops at the door; anywhere else, there's no door. */
export function onPage(next: Page): void {
  page = next;
  const key = keyOf(next);
  if (key === null) {
    // Leaving the videos is leaving their door behind: coming back to one means the door again.
    admitted = null;
    mode = "enter";
    door.hide();
  } else if (key !== admitted) {
    void openDoor();
  }
  report();
}

/** Starts watching the page's videos. Call once, as early as possible. */
export function startGate(): void {
  // A video that starts while the door is up is stopped at once — YouTube's autoplay included. Media events
  // don't bubble, so they're caught on the way down.
  document.addEventListener(
    "play",
    (e) => {
      if (door.open) (e.target as HTMLMediaElement).pause();
      report();
    },
    true,
  );
  for (const type of ["playing", "pause", "ended", "emptied", "waiting"]) document.addEventListener(type, report, true);
  document.addEventListener("visibilitychange", report);
  // While playing, a word every half minute: if Firefox closes mid-video, the visit counts up to the last one.
  setInterval(() => {
    if (reported) void ask({ type: "playing", playing: true }).then(applyAllowance, () => undefined);
  }, 30_000);
  onSavedChange(() => door.setSaved(currentSaved()));
}
