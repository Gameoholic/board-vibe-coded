import { isSaved, onSavedChange, toggleSaved } from "./saved";
import { shadowHost } from "./shadow";
import { describeLink, videoOfLink } from "./youtube";

// A bookmark on every video's thumbnail, top left: one press saves it for later, another takes it off the list.
// It shows when the thumbnail is pointed at, and stays once saved.

const CSS = `
button { width: 32px; height: 32px; border: none; border-radius: 8px; display: grid; place-items: center; cursor: pointer;
  background: rgba(15, 23, 42, 0.72); color: #ffffff; transition: opacity 0.15s, transform 0.15s; }
button:hover { transform: scale(1.08); }
button[aria-pressed="true"] { background: #ffffff; color: #0f172a; }
:host(:not([data-shown])) button[aria-pressed="false"] { opacity: 0; pointer-events: none; }
`;

const BOOKMARK = `<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z" fill="currentColor"/></svg>`;
const BOOKMARK_OPEN = `<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>`;

// Each thumbnail's button, to redraw when the list changes.
const buttons = new Map<HTMLElement, { id: string; button: HTMLButtonElement }>();

function draw(button: HTMLButtonElement, id: string): void {
  const saved = isSaved(id);
  button.setAttribute("aria-pressed", String(saved));
  button.setAttribute("aria-label", saved ? "Saved for later" : "Save for later");
  button.innerHTML = saved ? BOOKMARK : BOOKMARK_OPEN;
}

/** A thumbnail is a link to a video with a picture in it, big enough to be one (not a channel's avatar). The
 *  picture is what's measured: the link itself can be an inline box with no width of its own. */
function thumbnailLinks(): HTMLAnchorElement[] {
  return Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href*="/watch?v="], a[href^="/shorts/"]')).filter((a) => {
    const picture = a.querySelector("img");
    return !a.dataset.boardSave && picture !== null && picture.getBoundingClientRect().width >= 80;
  });
}

function attach(link: HTMLAnchorElement): void {
  const video = videoOfLink(link.href);
  if (!video) return;
  link.dataset.boardSave = video.id;
  const { host, root } = shadowHost("board-save", CSS);
  Object.assign(host.style, { position: "absolute", top: "8px", left: "8px", zIndex: "10" });
  if (getComputedStyle(link).position === "static") link.style.position = "relative";
  const button = document.createElement("button");
  button.type = "button";
  draw(button, video.id);
  // The press is the button's alone: never the link's, which would open the video.
  const swallow = (e: Event) => {
    e.preventDefault();
    e.stopPropagation();
  };
  for (const type of ["mousedown", "pointerdown", "pointerup", "mouseup"]) button.addEventListener(type, (e) => e.stopPropagation());
  button.addEventListener("click", (e) => {
    swallow(e);
    // The link's video now, which may not be the one it showed when the button was put on.
    const current = videoOfLink(link.href);
    if (current) void toggleSaved({ id: current.id, short: current.short, ...describeLink(link) });
  });
  root.append(button);
  link.addEventListener("mouseenter", () => (host.dataset.shown = ""));
  link.addEventListener("mouseleave", () => delete host.dataset.shown);
  link.append(host);
  buttons.set(host, { id: video.id, button });
}

/** Puts a button on every thumbnail there is now. Cheap to call often: done ones are skipped. */
export function addSaveButtons(): void {
  for (const link of thumbnailLinks()) attach(link);
  // YouTube reuses a thumbnail's link for another video as lists scroll: a button follows its link.
  for (const [host, entry] of buttons) {
    const link = host.parentElement as HTMLAnchorElement | null;
    if (!link || !host.isConnected) {
      buttons.delete(host);
      continue;
    }
    const video = videoOfLink(link.href);
    if (video && video.id !== entry.id) {
      entry.id = video.id;
      link.dataset.boardSave = video.id;
      draw(entry.button, video.id);
    }
  }
}

onSavedChange(() => {
  for (const { id, button } of buttons.values()) draw(button, id);
});
