import { formatPercent } from "@board/contracts";
import type { DoorInfo } from "../messages";
import { affordableMinutes, perMinute } from "../money";
import { shadowHost, unmount } from "./shadow";

// The door: a card over the blurred page (Extension Looks A4) saying what a minute of videos costs and what
// you have, with Watch locked for a few seconds (owner: "make me wait a couple of seconds before I can actually
// enter the video"), Save for later, and Not now. Locked outright when the points don't cover a minute (E1),
// or when they've run out partway through.

export type DoorMode =
  // Opening a video.
  | "enter"
  // The points ran out while watching.
  | "spent";

export interface DoorProps {
  mode: DoorMode;
  // Null while the board is being asked.
  info: DoorInfo | null;
  saved: boolean;
  onWatch: () => void;
  onSave: () => void;
  onNotNow: () => void;
}

const CSS = `
.scrim { position: fixed; inset: 0; z-index: 2147483647; display: grid; place-items: center; padding: 16px;
  background: color-mix(in srgb, var(--bg) 55%, transparent); backdrop-filter: blur(10px); font-family: var(--font); color: var(--text); }
.card { width: min(360px, 100%); background: var(--surface); border: 1px solid var(--border); border-radius: 18px;
  box-shadow: 0 18px 50px rgba(15, 23, 42, 0.22); padding: 20px 20px 16px; display: flex; flex-direction: column; gap: 12px; }
.card.arriving { animation: in 0.32s cubic-bezier(0.16, 1, 0.3, 1); }
@keyframes in { from { opacity: 0; transform: translateY(10px) scale(0.97); } }
.mark { font-weight: 800; font-size: 13px; color: var(--text-dim); }
.price { display: flex; align-items: baseline; gap: 8px; }
.price b { font-size: 40px; font-weight: 800; line-height: 1; color: var(--accent); font-variant-numeric: tabular-nums; }
.price span { font-weight: 600; font-size: 15px; color: var(--text-2); }
p { margin: 0; font-size: 15px; line-height: 1.45; color: var(--text-2); }
p b { color: var(--text); font-variant-numeric: tabular-nums; }
p.bad, p.bad b { color: var(--danger-text); }
.note { font-size: 13px; color: var(--text-dim); }
.actions { display: flex; align-items: center; gap: 8px; margin-top: 4px; }
.actions .ghost-btn:last-child { margin-left: auto; }
.watch { position: relative; overflow: hidden; min-width: 128px; }
.watch .fill { position: absolute; inset: 0 auto 0 0; width: 0; background: rgba(255, 255, 255, 0.24); }
.watch .label { position: relative; }
.lock { display: inline-flex; align-items: center; gap: 5px; font: 700 14px var(--font); color: var(--danger-text); padding: 0 4px; }
.save { border: 1px solid var(--border-strong); background: var(--surface); color: var(--text); font: 600 14px var(--font);
  border-radius: 8px; padding: 8px 12px; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; }
.save:hover { background: var(--hover); }
.save[aria-pressed="true"] { color: var(--accent); border-color: var(--accent); }
`;

const BOOKMARK = `<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z" fill="currentColor"/></svg>`;
const LOCK = `<svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 10V8a6 6 0 1 1 12 0v2h1v12H5V10h1zm2 0h8V8a4 4 0 1 0-8 0v2z" fill="currentColor"/></svg>`;

const minutesWords = (n: number) => (n === 1 ? "a minute" : `about ${n} minutes`);

export class Door {
  private host: HTMLElement | null = null;
  private root: ShadowRoot | null = null;
  private props: DoorProps | null = null;
  // When Watch unlocks (a real-time deadline), counted from the moment the price was on screen.
  private unlockAt = 0;
  private ticker = 0;
  // Only the door's first drawing slides in; redrawing it (saved, unlocked) doesn't.
  private arriving = false;

  get open() {
    return this.host !== null;
  }

  show(props: DoorProps): void {
    const priceArrived = props.info !== null && this.props?.info == null;
    const reopened = !this.host || this.props?.mode !== props.mode;
    this.props = props;
    if (!this.host) {
      const { host, root } = shadowHost("board-door", CSS);
      this.host = host;
      this.root = root;
      this.arriving = true;
      document.documentElement.append(host);
    }
    if (reopened || priceArrived) this.unlockAt = Date.now() + (props.info?.waitSeconds ?? 0) * 1000;
    this.render();
    window.clearInterval(this.ticker);
    if (Date.now() < this.unlockAt) this.ticker = window.setInterval(() => this.tick(), 100);
  }

  /** Redraws the door with the video saved or not, keeping everything else as it is. */
  setSaved(saved: boolean): void {
    if (!this.props || this.props.saved === saved) return;
    this.props = { ...this.props, saved };
    this.render();
  }

  hide(): void {
    window.clearInterval(this.ticker);
    if (this.host) unmount(this.host);
    this.host = null;
    this.root = null;
    this.props = null;
  }

  private tick(): void {
    const button = this.root?.querySelector<HTMLButtonElement>(".watch");
    const left = this.unlockAt - Date.now();
    if (!button || left <= 0) {
      window.clearInterval(this.ticker);
      this.render();
      return;
    }
    const total = (this.props?.info?.waitSeconds ?? 1) * 1000;
    button.querySelector<HTMLElement>(".fill")!.style.width = `${100 * (1 - left / total)}%`;
    button.querySelector(".label")!.textContent = `Watch in ${Math.ceil(left / 1000)}`;
  }

  private render(): void {
    if (!this.root || !this.props) return;
    const { mode, info, saved } = this.props;
    const price = info?.hourly != null ? formatPercent(Math.round(perMinute(info.hourly))) : "…";
    const lines: string[] = [];
    let locked = false;

    if (!info) {
      lines.push(`<p>Asking the board…</p>`);
      locked = true;
    } else if (info.problem === "refused") {
      lines.push(`<p class="bad">The board turned the extension away. Its key or reward needs setting again.</p>`);
      locked = true;
    } else if (info.problem === "unreachable") {
      lines.push(`<p>Can't reach the board. This visit is paid once it's back.</p>`);
    } else if (info.available !== null && info.hourly !== null) {
      const minutes = affordableMinutes(info.available, info.hourly);
      if (mode === "spent") {
        lines.push(`<p class="bad">That's all your points buy.</p>`);
        locked = true;
      } else if (minutes < 1) {
        lines.push(`<p class="bad">You have <b>${formatPercent(info.available)}</b>, not enough for a minute.</p>`);
        locked = true;
      } else {
        lines.push(`<p>You have <b>${formatPercent(info.available)}</b> · ${minutesWords(minutes)}.</p>`);
      }
    }
    if (info?.pretend) lines.push(`<p class="note">Pretend points, until the board is connected.</p>`);

    const waiting = Date.now() < this.unlockAt;
    const watch = locked
      ? `<span class="lock">${LOCK}Locked</span>`
      : `<button type="button" class="btn-primary watch" ${waiting ? "disabled" : ""}><span class="fill"></span><span class="label">${waiting ? `Watch in ${Math.ceil((this.unlockAt - Date.now()) / 1000)}` : "Watch"}</span></button>`;

    this.root.querySelector(".scrim")?.remove();
    const scrim = document.createElement("div");
    scrim.className = "scrim";
    scrim.innerHTML = `<div class="card${this.arriving ? " arriving" : ""}" role="dialog" aria-label="The Board">
      <div class="mark">[✓] The Board</div>
      <div class="price"><b>${price}</b><span>a minute of videos</span></div>
      ${lines.join("")}
      <div class="actions">${watch}
        <button type="button" class="save" aria-pressed="${saved}">${BOOKMARK}${saved ? "Saved" : "Save for later"}</button>
        <button type="button" class="ghost-btn notnow">Not now</button>
      </div></div>`;
    // The page's own shortcuts (space to play, k, arrows) mustn't reach YouTube while the door is up.
    this.arriving = false;
    scrim.addEventListener("keydown", (e) => e.stopPropagation());
    scrim.querySelector(".watch")?.addEventListener("click", () => this.props?.onWatch());
    scrim.querySelector(".save")!.addEventListener("click", () => this.props?.onSave());
    scrim.querySelector(".notnow")!.addEventListener("click", () => this.props?.onNotNow());
    this.root.append(scrim);
  }
}
