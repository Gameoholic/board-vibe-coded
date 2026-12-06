import { formatPercent, formatPercentFixed, percentDecimals } from "@board/contracts";

// The board's points counter, drawn by the extension's pages: the framed % (styles in look.ts → PLATE), the
// count from one value to another that holds its decimals while it moves (as PointsPlate does, so it never
// jumps as it lands), and the hit — the frame flinching and drops falling off it.

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A counter showing `value`, labelled `label`. */
export function plate(label: string, value: number): { root: HTMLElement; value: HTMLElement } {
  const root = document.createElement("div");
  root.className = "plate";
  for (const corner of ["tl", "tr", "bl", "br"]) {
    const tick = document.createElement("span");
    tick.className = `corner ${corner}`;
    root.append(tick);
  }
  const caption = document.createElement("span");
  caption.className = "plate-label";
  caption.textContent = label;
  const number = document.createElement("span");
  number.className = "plate-value";
  number.textContent = formatPercent(value);
  root.append(caption, number);
  return { root, value: number };
}

/** Counts `el` from one value to another over `ms`, easing out, and lands on exactly `to`'s digits. */
export function countTo(el: HTMLElement, from: number, to: number, ms = 900): Promise<void> {
  return new Promise((resolve) => {
    const decimals = percentDecimals(to);
    const start = performance.now();
    let landed = false;
    const land = () => {
      if (landed) return;
      landed = true;
      el.textContent = formatPercent(to);
      resolve();
    };
    if (reduced() || ms <= 0) return land();
    const step = (now: number) => {
      if (landed) return;
      const t = Math.min(1, (now - start) / ms);
      const eased = 1 - Math.pow(1 - t, 4);
      if (t < 1) {
        el.textContent = formatPercentFixed(Math.round(from + (to - from) * eased), decimals);
        requestAnimationFrame(step);
      } else land();
    };
    requestAnimationFrame(step);
    // Frames stop in a tab that isn't drawn; the count still lands on time, and what waits on it goes on.
    setTimeout(land, ms + 80);
  });
}

/** The frame taking a hit: a squash and a shake. `strength` 0–1. */
export function flinch(el: HTMLElement, strength = 1): void {
  if (reduced()) return;
  const k = strength;
  el.animate(
    [
      { transform: "none" },
      { transform: `scale(${1 - 0.16 * k}) translateX(${-5 * k}px)` },
      { transform: `scale(${1 + 0.05 * k}) translateX(${5 * k}px)` },
      { transform: `scale(${1 - 0.02 * k}) translateX(${-2 * k}px)` },
      { transform: "none" },
    ],
    { duration: 520, easing: "ease-out" },
  );
}

/** Drops falling off the bottom of `el` — points leaving. */
export function drops(el: HTMLElement, count: number, fall = 1): void {
  if (reduced()) return;
  const box = el.getBoundingClientRect();
  for (let i = 0; i < count; i++) {
    const drop = document.createElement("span");
    drop.className = "drop";
    drop.style.left = `${box.left + box.width * (0.15 + Math.random() * 0.7)}px`;
    drop.style.top = `${box.bottom - 6}px`;
    document.body.append(drop);
    drop.animate(
      [
        { transform: "translate(0, 0)", opacity: 1 },
        { transform: `translate(${(Math.random() - 0.5) * 30}px, ${(60 + Math.random() * 90) * fall}px) scale(0.6)`, opacity: 0 },
      ],
      { duration: 650 + Math.random() * 450, easing: "cubic-bezier(.4,0,1,1)", delay: Math.random() * 120, fill: "forwards" },
    );
    // A timer, not the animation's end, removes it: an animation that never runs must not leave drops behind.
    setTimeout(() => drop.remove(), 1300);
  }
}
