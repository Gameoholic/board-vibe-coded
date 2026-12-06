import type { SavedVideo } from "../store";
import { onSavedChange, savedList, toggleSaved } from "./saved";
import { shadowHost, unmount } from "./shadow";

// "Saved for later", written at the top of YouTube's home page above its own grid: the videos saved from the
// door or a thumbnail, newest first, one row of them and the rest behind "Show more". It isn't there when
// nothing is saved. It sits in YouTube's own type and colours, so it reads as part of the page.

const ROW = 4;

const CSS = `
:host { display: block; margin: 8px 0 24px; font-family: Roboto, Arial, sans-serif; color: var(--yt-spec-text-primary, var(--text)); }
.head { display: flex; align-items: baseline; gap: 8px; margin: 0 0 12px; font-size: 20px; font-weight: 700; }
.head span { font-size: 14px; font-weight: 500; color: var(--yt-spec-text-secondary, var(--text-2)); }
.grid { display: grid; grid-template-columns: repeat(${ROW}, minmax(0, 1fr)); gap: 16px; }
.video { position: relative; min-width: 0; display: flex; flex-direction: column; gap: 8px; color: inherit; text-decoration: none; }
.thumb { position: relative; aspect-ratio: 16 / 9; border-radius: 12px; overflow: hidden; background: var(--yt-spec-badge-chip-background, var(--hover)); }
.thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
.title { font-size: 15px; font-weight: 500; line-height: 21px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.meta { font-size: 13px; color: var(--yt-spec-text-secondary, var(--text-2)); line-height: 18px; }
.unsave { position: absolute; top: 8px; left: 8px; width: 32px; height: 32px; border: none; border-radius: 8px; display: grid; place-items: center;
  background: #ffffff; color: #0f172a; cursor: pointer; }
.unsave:hover { transform: scale(1.08); }
.more { display: flex; justify-content: center; margin-top: 12px; }
.more button { border: none; border-radius: 18px; padding: 8px 16px; cursor: pointer; font: 500 14px Roboto, Arial, sans-serif;
  background: var(--yt-spec-badge-chip-background, var(--hover)); color: var(--yt-spec-text-primary, var(--text)); }
@media (max-width: 1000px) { .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
`;

const BOOKMARK = `<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z" fill="currentColor"/></svg>`;

const DAY_MS = 24 * 60 * 60 * 1000;
function savedWhen(at: number): string {
  const days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / DAY_MS);
  if (days <= 0) return "Saved today";
  if (days === 1) return "Saved yesterday";
  return `Saved ${days} days ago`;
}

let section: { host: HTMLElement; root: ShadowRoot } | null = null;
let showingAll = false;

function card(video: SavedVideo): HTMLElement {
  const link = document.createElement("a");
  link.className = "video";
  link.href = video.short ? `/shorts/${encodeURIComponent(video.id)}` : `/watch?v=${encodeURIComponent(video.id)}`;
  const thumb = document.createElement("div");
  thumb.className = "thumb";
  const img = document.createElement("img");
  img.alt = "";
  img.loading = "lazy";
  img.src = `https://i.ytimg.com/vi/${encodeURIComponent(video.id)}/mqdefault.jpg`;
  const unsave = document.createElement("button");
  unsave.type = "button";
  unsave.className = "unsave";
  unsave.setAttribute("aria-label", "Take off Saved for later");
  unsave.innerHTML = BOOKMARK;
  unsave.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    void toggleSaved(video);
  });
  thumb.append(img, unsave);
  const title = document.createElement("div");
  title.className = "title";
  title.textContent = video.title || "A saved video";
  const meta = document.createElement("div");
  meta.className = "meta";
  meta.textContent = [video.channel, savedWhen(video.savedAt)].filter(Boolean).join(" · ");
  link.append(thumb, title, meta);
  return link;
}

function render(): void {
  if (!section) return;
  const list = savedList();
  // Inline, because the host's own :host rule outranks the hidden attribute.
  section.host.style.display = list.length === 0 ? "none" : "";
  section.root.querySelector(".body")?.remove();
  const body = document.createElement("div");
  body.className = "body";
  const head = document.createElement("h2");
  head.className = "head";
  head.innerHTML = `Saved for later <span></span>`;
  head.querySelector("span")!.textContent = String(list.length);
  const grid = document.createElement("div");
  grid.className = "grid";
  for (const video of showingAll ? list : list.slice(0, ROW)) grid.append(card(video));
  body.append(head, grid);
  if (list.length > ROW) {
    const more = document.createElement("div");
    more.className = "more";
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = showingAll ? "Show less" : `Show ${list.length - ROW} more`;
    button.addEventListener("click", () => {
      showingAll = !showingAll;
      render();
    });
    more.append(button);
    body.append(more);
  }
  section.root.append(body);
}

/** Keeps the section at the top of the home page's grid while on the home page, and away from every other. */
export function placeHomeSection(onHome: boolean): void {
  const grid = onHome ? document.querySelector('ytd-browse[page-subtype="home"] ytd-rich-grid-renderer #contents') : null;
  if (!grid) {
    if (!onHome && section) {
      unmount(section.host);
      section = null;
    }
    return;
  }
  if (section && section.host.nextElementSibling === grid) return;
  if (!section) {
    section = shadowHost("board-saved", CSS);
    render();
  }
  // YouTube rebuilds its grid now and then: the section goes back above whichever grid is there.
  grid.parentElement!.insertBefore(section.host, grid);
}

onSavedChange(render);
