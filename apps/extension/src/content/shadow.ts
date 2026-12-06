import { BUTTONS, SHADOW_TOKENS } from "../look";
import { youTubeDark } from "./youtube";

// Everything the extension draws on YouTube lives in a shadow root, so YouTube's styles can't reach in and
// ours can't leak out. Each one follows YouTube's light or dark theme.

const mounted = new Set<HTMLElement>();

/** A host element with a styled shadow root; place the host wherever it belongs. */
export function shadowHost(tag: string, css: string): { host: HTMLElement; root: ShadowRoot } {
  const host = document.createElement(tag);
  const root = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = `${SHADOW_TOKENS}${BUTTONS}${css}`;
  root.append(style);
  host.dataset.theme = youTubeDark() ? "dark" : "light";
  mounted.add(host);
  return { host, root };
}

export const unmount = (host: HTMLElement) => {
  host.remove();
  mounted.delete(host);
};

// YouTube switches theme by an attribute on <html>; every host follows.
new MutationObserver(() => {
  const theme = youTubeDark() ? "dark" : "light";
  for (const host of mounted) host.dataset.theme = theme;
}).observe(document.documentElement, { attributes: true, attributeFilter: ["dark"] });
