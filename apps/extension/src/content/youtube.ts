// What the extension needs to know about YouTube's page, in one place: which kind of page it's on, when that
// changes (YouTube moves between pages without reloading), its videos, and a video's title and channel. YouTube
// changes its markup often; everything that depends on it is here, so a change is fixed here.

export type Page = { kind: "watch"; id: string } | { kind: "short"; id: string } | { kind: "home" } | { kind: "other" };

export function pageOf(url: URL): Page {
  if (url.pathname === "/watch") {
    const id = url.searchParams.get("v");
    return id ? { kind: "watch", id } : { kind: "other" };
  }
  const short = url.pathname.match(/^\/shorts\/([\w-]+)/);
  if (short) return { kind: "short", id: short[1] };
  if (url.pathname === "/") return { kind: "home" };
  return { kind: "other" };
}

export const currentPage = () => pageOf(new URL(location.href));

/** Calls `onChange` with the page whenever YouTube moves to another — through its own navigation event, and a
 *  check of the address as a fallback for any move that doesn't fire it. */
export function onPageChange(onChange: (page: Page) => void): void {
  let last = "";
  const check = () => {
    if (location.href === last) return;
    last = location.href;
    onChange(currentPage());
  };
  document.addEventListener("yt-navigate-finish", check);
  window.addEventListener("popstate", check);
  setInterval(check, 500);
  check();
}

export const videos = () => Array.from(document.querySelectorAll("video"));

/** Whether any video on the page is playing now (Shorts keep the next few loaded, paused). */
export const anyPlaying = () => videos().some((v) => !v.paused && !v.ended && v.readyState > 2);

/** Whether YouTube is in its dark theme — what the extension draws follows it. */
export const youTubeDark = () => document.documentElement.hasAttribute("dark");

/** The video a link opens, or null when it isn't one. */
export function videoOfLink(href: string): { id: string; short: boolean } | null {
  const page = pageOf(new URL(href, location.origin));
  if (page.kind === "watch") return { id: page.id, short: false };
  if (page.kind === "short") return { id: page.id, short: true };
  return null;
}

const text = (el: Element | null | undefined) => el?.textContent?.trim().replace(/\s+/g, " ") ?? "";

// The boxes YouTube draws a video in, old and new: the home grid, search, the list beside a video, Shorts.
const VIDEO_BOX =
  "ytd-rich-item-renderer, ytd-video-renderer, ytd-compact-video-renderer, ytd-grid-video-renderer, ytd-playlist-video-renderer, ytd-reel-item-renderer, yt-lockup-view-model, ytm-shorts-lockup-view-model";

/** The title and channel shown with a thumbnail link, as best the page says them. */
export function describeLink(link: HTMLAnchorElement): { title: string; channel: string } {
  const box = link.closest(VIDEO_BOX);
  const title =
    text(box?.querySelector("#video-title, a#video-title-link, h3 a, h3, .yt-lockup-metadata-view-model__title, [class*='title']")) ||
    link.getAttribute("title") ||
    text(link.querySelector("img")?.parentElement) ||
    "";
  const channel = text(box?.querySelector("ytd-channel-name a, #channel-name a, .yt-content-metadata-view-model__metadata-text"));
  return { title, channel };
}

/** The title and channel of the video this page is playing. */
export function describePage(): { title: string; channel: string } {
  const title = text(document.querySelector("ytd-watch-metadata h1, h1.ytd-watch-metadata, ytd-reel-video-renderer[is-active] h2")) || document.title.replace(/\s*-\s*YouTube$/, "");
  const channel = text(document.querySelector("ytd-watch-metadata ytd-channel-name a, #owner ytd-channel-name a, ytd-reel-video-renderer[is-active] ytd-channel-name a"));
  return { title, channel };
}
