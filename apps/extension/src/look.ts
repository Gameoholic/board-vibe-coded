// The board's look, for everything the extension draws: its pages (the toolbar popup, settings, the bill) and
// what it puts on YouTube (the door, the save buttons, the "Saved for later" section). The colours are the
// board's own theme tokens (apps/web/src/theme.css — Light, and its Dark), copied for the few the extension
// uses: the extension can't load the board's stylesheet, and it's one place here to keep in step.

const LIGHT = {
  "--bg": "#f7f7f9",
  "--surface": "#ffffff",
  "--surface-2": "#f8fafc",
  "--hover": "#f1f5f9",
  "--border": "#e5e7eb",
  "--border-strong": "#cbd5e1",
  "--text": "#0f172a",
  "--text-2": "#475569",
  "--text-dim": "#94a3b8",
  "--danger-text": "#dc2626",
  "--danger-soft": "#fef2f2",
  "--good-text": "#16a34a",
  "--accent": "#2563eb",
  "--scrim": "rgba(15, 23, 42, 0.32)",
};

const DARK: typeof LIGHT = {
  "--bg": "#0b0e15",
  "--surface": "#151a25",
  "--surface-2": "#1a2030",
  "--hover": "#212839",
  "--border": "#262d3d",
  "--border-strong": "#384157",
  "--text": "#e6e9f0",
  "--text-2": "#a9b2c3",
  "--text-dim": "#6c768b",
  "--danger-text": "#f87171",
  "--danger-soft": "rgba(239, 68, 68, 0.13)",
  "--good-text": "#4ade80",
  "--accent": "#60a5fa",
  "--scrim": "rgba(0, 0, 0, 0.5)",
};

const declarations = (tokens: typeof LIGHT) =>
  Object.entries(tokens)
    .map(([name, value]) => `${name}: ${value};`)
    .join(" ");

// The counter's red is the same in every theme on the board (PointsPlate), so it isn't a token there either.
const FIXED = `--counter: #ef4444; --font: "Urbanist", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;`;

/** The tokens for one of the extension's own pages, following the system's light or dark. */
export const PAGE_TOKENS = `:root { ${declarations(LIGHT)} ${FIXED} color-scheme: light; }
@media (prefers-color-scheme: dark) { :root { ${declarations(DARK)} color-scheme: dark; } }`;

/** The tokens inside something drawn on YouTube: its host carries `data-theme` from YouTube's own dark mode. */
export const SHADOW_TOKENS = `:host { ${declarations(LIGHT)} ${FIXED} all: initial; }
:host([data-theme="dark"]) { ${declarations(DARK)} }`;

/** Buttons as the board draws them (App.css: .btn-primary, .ghost-btn). */
export const BUTTONS = `
.btn-primary { border: none; background: var(--text); color: var(--surface); font: 600 0.85rem var(--font); border-radius: 8px; padding: 9px 16px; cursor: pointer; }
.btn-primary:hover:not(:disabled) { opacity: 0.85; }
.btn-primary:disabled { opacity: 0.4; cursor: not-allowed; }
.ghost-btn { border: none; background: none; color: var(--text-dim); font: 600 0.85rem var(--font); padding: 0 8px; cursor: pointer; }
.ghost-btn:hover { color: var(--text); }
button:focus-visible, a:focus-visible, input:focus-visible, select:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
`;

/** The board's points counter (PointsPlate): corner ticks, a label, and the % in red. */
export const PLATE = `
.plate { position: relative; display: inline-flex; flex-direction: column; align-items: center; padding: 12px 18px; min-width: 120px; border-radius: 14px; font-family: var(--font); }
.plate .corner { position: absolute; width: 14px; height: 14px; border-color: var(--counter); border-style: solid; }
.plate .tl { top: 0; left: 0; border-width: 2px 0 0 2px; }
.plate .tr { top: 0; right: 0; border-width: 2px 2px 0 0; }
.plate .bl { bottom: 0; left: 0; border-width: 0 0 2px 2px; }
.plate .br { bottom: 0; right: 0; border-width: 0 2px 2px 0; }
.plate-label { font-size: 0.65rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: var(--text-dim); }
.plate-value { font-size: 2.1rem; font-weight: 800; color: var(--counter); font-variant-numeric: tabular-nums; line-height: 1.15; white-space: nowrap; }
.drop { position: fixed; z-index: 10; width: 7px; height: 10px; border-radius: 50% 50% 50% 50% / 60% 60% 40% 40%; background: var(--counter); pointer-events: none; }
`;

/** Puts the page tokens and the shared pieces' styles into one of the extension's pages. */
export function applyPageLook(extra = ""): void {
  const style = document.createElement("style");
  style.textContent = `${PAGE_TOKENS}${BUTTONS}${PLATE}${extra}`;
  document.head.append(style);
}
